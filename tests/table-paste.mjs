import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-paste-"));
const file = path.join(tmp, "table.md");
const original = "| 名称 | 地址 | 状态 |\n| --- | --- | --- |\n| A | 前后 | OK |\n| B |  | OK |\n\n文末\n";
fs.writeFileSync(file, original);
const exe = process.env.APPTYPORA_TEST_EXE;
const app = await electron.launch({
  executablePath: exe || path.resolve("node_modules/electron/dist/electron.exe"),
  args: exe ? [] : ["."],
  env: {...process.env, APPTYPORA_TEST:"1", APPTYPORA_USER_DATA:path.join(tmp,"profile"), APPTYPORA_TEST_FILE:file}
});
const ips = ["52.74.199.175","54.169.118.227","18.139.13.19\\"];
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(8000);
  const root = page.locator("#editor .vditor-ir .vditor-reset").first();
  const cell = root.locator("tbody tr:first-child td:nth-child(2)");
  await cell.waitFor();
  const cells = root.locator("tbody td");
  for (const [index, start, end, newline, rich] of [
    [1, 1, 1, "\r\n", true],
    [4, 0, 0, "\n", false],
    [1, 0, 2, "\r", false],
  ]) {
    fs.writeFileSync(file, original);
    await page.evaluate(file => window.__appTest.openFile(file), file);
    await cells.nth(index).click();
    await cells.nth(index).evaluate((td, {start, end, text, rich}) => {
      const range = document.createRange();
      range.selectNodeContents(td);
      if (end) {
        range.setStart(td.firstChild, start);
        range.setEnd(td.firstChild, end);
      } else range.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      const data = new DataTransfer();
      data.setData("text/plain", text);
      if (rich) data.setData("text/html", text.split(/\r\n/).map(line => "<p>" + line + "</p>").join(""));
      td.closest("[contenteditable]").dispatchEvent(new ClipboardEvent("paste", {
        bubbles:true, cancelable:true, clipboardData:data,
      }));
    }, {start, end, text:ips.join(newline), rich});
    const expected = ["A", "前后", "OK", "B", "", "OK"];
    expected[index] = (start ? "前" : "") + ips.join("\n") + (end === 1 ? "后" : "");
    await page.waitForFunction(() => window.__appTest.getState().dirty);
    const verify = async () => {
      assert.equal(await root.locator("tr").count(), 3);
      assert.deepEqual(await cells.allInnerTexts(), expected);
    };
    await verify();
    await page.evaluate(() => window.__appTest.save());
    const saved = fs.readFileSync(file,"utf8");
    assert.equal(saved.match(/<br\s*\/?>/g)?.length, 2);
    assert.equal(saved.trimEnd().endsWith("文末"), true);
    await page.evaluate(file => window.__appTest.openFile(file), file);
    await cell.waitFor();
    await verify();
  }
  console.log("TABLE PASTE TESTS PASSED");
} finally {
  await app.close();
  fs.rmSync(tmp,{recursive:true,force:true});
}
