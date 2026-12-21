import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";
import XLSX from "@e965/xlsx";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-typora-rightlinks-"));
const profile = path.join(tmp, "profile");
const docs = path.join(tmp, "docs");
fs.mkdirSync(profile, { recursive: true });
fs.mkdirSync(docs, { recursive: true });
const java = path.join(docs, "Sample.java");
fs.writeFileSync(java, "public class Sample {\n  int value = 1;\n}\n", "utf8");
const note = path.join(docs, "note.md");
fs.writeFileSync(note, "# 参考笔记\n\n正文内容。\n", "utf8");
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["名称", "值"], ["Alpha", 1]]), "Sheet1");
const xlsx = path.join(docs, "table.xlsx");
fs.writeFileSync(xlsx, XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
const linker = path.join(docs, "linker.md");
fs.writeFileSync(linker, [
  "# 链接测试",
  "",
  "[代码](Sample.java)",
  "",
  "[表格](table.xlsx)",
  "",
  "[文档](note.md)",
  "",
  "[网页](https://example.com)",
  "",
  "[跳转中文](#支付说明)",
  "",
  "[跳转英文](#api-guide)",
  "",
  "[重复标题](#支付说明-1)",
  "",
  "[编码空格](#支付%20流程)",
  "",
  "正文\n\n".repeat(45),
  "## 支付说明",
  "",
  "内容\n\n".repeat(35),
  "## API Guide",
  "",
  "内容\n\n".repeat(35),
  "## 支付说明",
  "",
  "内容\n\n".repeat(35),
  "## 支付 流程",
  "",
  "结尾\n\n".repeat(25),
  "",
].join("\n"), "utf8");

const packagedExe = process.env.APPTYPORA_TEST_EXE;
let app;
try {
  app = await electron.launch({
    executablePath: packagedExe || path.resolve("node_modules/electron/dist/electron.exe"),
    args: packagedExe ? [] : ["."],
    env: {
      ...process.env,
      APPTYPORA_TEST: "1",
      APPTYPORA_USER_DATA: profile,
      APPTYPORA_TEST_FILE: linker,
    },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
  page.setDefaultTimeout(15000);
  await page.waitForSelector("#editor .vditor-ir .vditor-reset");
  await page.waitForFunction(() => !!window.__appTest);

  const activeTitle = () => page.locator(".rd-tab.active .rd-tab-title").innerText();
  const link = label => page.locator('#editor .vditor-ir__node[data-type="a"]', { hasText: label }).first();
  const rightVisible = () => page.locator("#rightdock").isVisible();

  const expectHeading = (mode, index) => page.waitForFunction(([mode, index]) => {
    const rect = document.querySelectorAll("#editor ." + mode + " h2")[index]?.getBoundingClientRect();
    const pane = document.querySelector("#editor ." + mode).getBoundingClientRect();
    return rect && rect.top >= pane.top - 1 && rect.bottom <= pane.bottom + 1;
  }, [mode, index], { timeout: 2500 });
  await link("跳转中文").click();
  await expectHeading("vditor-ir", 0);
  await link("跳转英文").click({ modifiers: ["Control"] });
  await expectHeading("vditor-ir", 1);
  await link("重复标题").click();
  await expectHeading("vditor-ir", 2);
  await link("编码空格").click();
  await expectHeading("vditor-ir", 3);

  // The right dock starts hidden. Ctrl+click opens the target directly, not Start.
  assert.equal(await rightVisible(), false);
  await link("代码").click({ modifiers: ["Control"] });
  await page.locator("#rightdock").waitFor({ state: "visible" });
  await page.locator("#rightdock-panels .rd-panel:not([hidden]) .rd-code-view").waitFor();
  assert.equal(await activeTitle(), "Sample.java");
  assert.equal(await page.locator("#rightdock-start").isHidden(), true);
  assert.equal(await page.locator(".rd-tab").count(), 1);

  // Same target activates the existing tab instead of duplicating it.
  await link("代码").click({ modifiers: ["Control"] });
  await page.waitForTimeout(200);
  assert.equal(await page.locator(".rd-tab").count(), 1);

  // Other local targets route to their own tabs.
  await link("表格").click({ modifiers: ["Control"] });
  await page.locator("#rightdock-panels .rd-panel:not([hidden]) .sheet").waitFor();
  assert.equal(await activeTitle(), "table.xlsx");
  await link("文档").click({ modifiers: ["Control"] });
  await page.locator("#rightdock-panels .rd-panel:not([hidden]) .rd-markdown").waitFor();
  assert.equal(await activeTitle(), "note.md");

  // Right-click link menu opens the target in the dock.
  await link("代码").click({ button: "right" });
  await page.locator("#context-menu").waitFor({ state: "visible" });
  await page.locator("#context-menu button", { hasText: "在右侧打开" }).click();
  await page.locator("#rightdock-panels .rd-panel:not([hidden]) .rd-code-view").waitFor();
  assert.equal(await activeTitle(), "Sample.java");

  // Source mode supports Ctrl+click on Markdown links as well.
  await page.evaluate(() => window.__appTest.setMode("source"));
  await page.locator("#editor .vditor-sv").waitFor();
  await page.locator(".rd-tab-title", { hasText: "table.xlsx" }).click();
  assert.equal(await activeTitle(), "table.xlsx");
  const sourceClicked = await page.evaluate(() => {
    const sv = document.querySelector("#editor textarea.vditor-sv");
    if (!sv) return false;
    const index = sv.value.indexOf("Sample.java");
    if (index < 0) return false;
    sv.focus();
    sv.setSelectionRange(index + 2, index + 2);
    sv.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true, button: 0 }));
    return true;
  });
  assert.equal(sourceClicked, true, "source mode should expose the Markdown link text");
  await page.locator("#rightdock-panels .rd-panel:not([hidden]) .rd-code-view").waitFor();
  assert.equal(await activeTitle(), "Sample.java");

  const sourceJump = await page.evaluate(() => {
    const sv = document.querySelector("#editor textarea.vditor-sv");
    const offset = sv.value.indexOf("#支付说明");
    sv.setSelectionRange(offset, offset);
    sv.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true, button: 0 }));
    return sv.value.slice(sv.selectionStart).startsWith("## 支付说明");
  });
  assert.ok(sourceJump);

  // Split preview: single click does not navigate; Ctrl+click opens the target.
  await page.evaluate(() => window.__appTest.setMode("split"));
  await page.locator("#editor .vditor-preview").waitFor();
  await page.locator(".vditor-preview a", { hasText: "跳转中文" }).first().click();
  await expectHeading("vditor-preview", 0);
  await page.locator(".vditor-preview a", { hasText: "跳转英文" }).first().click({ modifiers: ["Control"] });
  await expectHeading("vditor-preview", 1);
  assert.equal(await activeTitle(), "Sample.java");
  const previewLink = page.locator("#editor .vditor-preview a", { hasText: "表格" }).first();
  await previewLink.click();
  await page.waitForTimeout(300);
  assert.equal(await activeTitle(), "Sample.java");
  assert.equal(await page.evaluate(() => window.__appTest.getState().currentFilePath), linker);
  await previewLink.click({ modifiers: ["Control"] });
  await page.locator("#rightdock-panels .rd-panel:not([hidden]) .sheet").waitFor();
  assert.equal(await activeTitle(), "table.xlsx");

  // Main document is untouched.
  const state = await page.evaluate(() => window.__appTest.getState());
  assert.equal(state.currentFilePath, linker);
  assert.equal(state.dirty, false);
  assert.deepEqual(errors, []);
  console.log("RIGHT DOCK LINK TESTS PASSED");
} finally {
  if (app) await app.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
