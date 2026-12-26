import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-paste-inline-"));
const file = path.join(tmp, "table.md");
const original = [
  "| 名称 | 中间 | 备注 |",
  "| --- | --- | --- |",
  "| A | 前后 | `DE61.11`：`0 → 6` |",
  "| B | 中间 | 普通文本 |",
  "",
  "文末",
  "",
].join("\n");
fs.writeFileSync(file, original);
const exe = process.env.APPTYPORA_TEST_EXE;
const app = await electron.launch({
  executablePath: exe || path.resolve("node_modules/electron/dist/electron.exe"),
  args: exe ? [] : ["."],
  env: { ...process.env, APPTYPORA_TEST: "1", APPTYPORA_USER_DATA: path.join(tmp, "profile"), APPTYPORA_TEST_FILE: file },
});
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(8000);
  const root = page.locator("#editor .vditor-ir .vditor-reset").first();
  const cell = root.locator("tbody tr:first-child td:nth-child(3)");
  await cell.waitFor();

  async function visibleCell() {
    return cell.evaluate(td => {
      const clone = td.cloneNode(true);
      clone.querySelectorAll(".vditor-ir__marker").forEach(node => node.remove());
      clone.querySelectorAll("br").forEach(node => node.replaceWith(document.createTextNode("\n")));
      return clone.textContent;
    });
  }

  async function pasteAtCode(text) {
    fs.writeFileSync(file, original);
    await page.evaluate(file => window.__appTest.openFile(file), file);
    await page.waitForFunction(file => window.__appTest.getState().currentFilePath === file, file);
    await cell.waitFor();
    await cell.evaluate((td, text) => {
      // 光标放在第一个行内代码 DE61.11 的 DE6 之后。
      const code = td.querySelector("code").firstChild;
      const range = document.createRange();
      range.setStart(code, 3);
      range.collapse(true);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      const data = new DataTransfer();
      data.setData("text/plain", text);
      td.closest("[contenteditable]").dispatchEvent(new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      }));
    }, text);
    await page.waitForTimeout(500);
  }

  // 多行纯文本粘贴到行内代码中：换行必须留在原单元格，不能转成新表格行。
  const multiline = "第一行\r\n第二行\r\n";
  await pasteAtCode(multiline);
  assert.equal(await root.locator("tr").count(), 3, "多行粘贴不能改变表格行数");
  assert.equal(await visibleCell(), "DE6第一行\n第二行\n1.11：0 → 6");
  await page.evaluate(() => window.__appTest.save());
  let saved = fs.readFileSync(file, "utf8");
  assert.equal(saved.match(/<br\s*\/?>/g)?.length, 2, "换行应保存为单元格内的 br");
  assert.equal(saved.split(/\r?\n/).filter(line => line.startsWith("|")).length, 4, "保存后仍是两行数据");
  await page.evaluate(file => window.__appTest.openFile(file), file);
  await cell.waitFor();
  assert.equal(await root.locator("tr").count(), 3, "重新打开后不能多出表格行");
  assert.equal(await visibleCell(), "DE6第一行\n第二行\n1.11：0 → 6");

  // 用户原始场景：粘贴内容本身含行内代码和末尾换行。
  await pasteAtCode("`DE61.11`：`0 → 6`\n");
  assert.equal(await root.locator("tr").count(), 3, "带行内代码和末尾换行的粘贴不能新增行");
  assert.equal(await visibleCell(), "DE6DE61.11：0 → 6\n1.11：0 → 6");
  await page.evaluate(() => window.__appTest.save());
  saved = fs.readFileSync(file, "utf8");
  assert.equal(saved.trimEnd().endsWith("文末"), true);
  await page.evaluate(file => window.__appTest.openFile(file), file);
  await cell.waitFor();
  assert.equal(await root.locator("tr").count(), 3, "保存重开后不能多出表格行");
  assert.equal(await visibleCell(), "DE6DE61.11：0 → 6\n1.11：0 → 6");

  console.log("TABLE INLINE-CODE PASTE TESTS PASSED");
} finally {
  await Promise.race([app.close(), new Promise(resolve => setTimeout(resolve, 3000))]);
  try { app.process().kill(); } catch {}
  fs.rmSync(tmp, { recursive: true, force: true });
}
