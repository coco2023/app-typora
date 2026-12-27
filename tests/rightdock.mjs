import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";
import XLSX from "@e965/xlsx";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-typora-rightdock-"));
const profile = path.join(tmp, "profile");
const docs = path.join(tmp, "reference");
const assets = path.join(docs, "assets");
fs.mkdirSync(profile, { recursive: true });
fs.mkdirSync(assets, { recursive: true });

const starter = path.join(tmp, "starter.md");
fs.writeFileSync(starter, "# 主文档\n\n主编辑区内容。\n", "utf8");
const markdown = path.join(docs, "notes.md");
fs.writeFileSync(markdown, [
  "# 右侧参考文档",
  "",
  "这是右侧浏览区渲染的 Markdown。",
  "",
  "![示例](assets/sample.png)",
  "",
  "```js",
  "const value = 42;",
  "```",
  "",
].join("\n"), "utf8");
fs.copyFileSync(path.resolve("assets/icon.png"), path.join(assets, "sample.png"));
const code = path.join(docs, "Sample.java");
fs.writeFileSync(code, [
  "package demo;",
  "",
  "public class Sample {",
  "  public static void main(String[] args) {",
  "    System.out.println(\"hello\");",
  "  }",
  "}",
  "",
].join("\n"), "utf8");
const image = path.join(docs, "picture.png");
fs.copyFileSync(path.resolve("assets/icon.png"), image);
const unknown = path.join(docs, "archive.bin");
fs.writeFileSync(unknown, Buffer.from([0, 1, 2, 3, 4, 5]));
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["名称", "数量"], ["Alpha", 2]]), "Sheet1");
XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([...Array(210).fill([]), ["BeyondPage"]]), "Sheet2");
const sheet = path.join(docs, "table.xlsx");
fs.writeFileSync(sheet, XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));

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
      APPTYPORA_TEST_FILE: starter,
    },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
  page.on("console", message => { if (message.type() === "error") console.error(message.text()); });
  page.setDefaultTimeout(15000);
  await page.waitForSelector("#editor .vditor-ir .vditor-reset");
  await page.waitForFunction(() => !!window.__appTest);

  const openRightFile = filePath => page.evaluate((target) => {
    window.__appTest.rightDock.openFile(target);
  }, filePath);
  const activeTitle = () => page.locator(".rd-tab.active .rd-tab-title").innerText();
  const activePanel = () => page.locator("#rightdock-panels .rd-panel:not([hidden])");

  // Default hidden, Start page after opening.
  assert.equal(await page.locator("#rightdock").isHidden(), true, "right dock should be hidden by default");
  await page.click("#btn-rightdock");
  await page.locator("#rightdock-start").waitFor();
  assert.equal(await page.locator("#rightdock").isVisible(), true);
  assert.equal(await page.locator(".rd-tab").count(), 0);
  assert.equal(await page.locator('#rightdock-start [data-rd-action="file"]').isEnabled(), true);
  assert.equal(await page.locator('#rightdock-start [data-rd-action="project"]').isEnabled(), true);
  assert.equal(await page.locator('#rightdock-start [data-rd-action="browser"]').isEnabled(), true);

  await page.waitForFunction(path => window.__appTest.getState().currentFilePath === path, starter);
  const before = await page.evaluate(() => window.__appTest.getState());

  // Markdown renders read-only with local images resolved.
  await openRightFile(markdown);
  await activePanel().locator(".rd-markdown").waitFor();
  assert.equal(await page.locator("#rightdock-start").isHidden(), true);
  assert.equal(await activeTitle(), "notes.md");
  assert.match(await activePanel().locator(".rd-markdown").innerText(), /右侧参考文档/);
  await page.waitForFunction(() => {
    const image = document.querySelector("#rightdock-panels .rd-panel:not([hidden]) .rd-markdown img");
    return image && image.complete && image.naturalWidth > 0;
  });
  await activePanel().locator(".rd-markdown").hover();
  await page.keyboard.press("Control+f");
  const search = page.locator("#find-input");
  await search.waitFor({timeout:3000});
  await page.waitForFunction(() => document.querySelector("#find-scope").textContent === "右侧阅读区");
  await search.fill("右侧参考文档");
  await page.waitForFunction(() => document.querySelector("#find-count").textContent === "1/1");
  assert.equal(await page.locator("#find-scope").innerText(), "右侧阅读区");
  const rightBox = await search.boundingBox();
  await page.locator("#editor .vditor-ir .vditor-reset").first().hover();
  await page.keyboard.press("Control+f");
  await page.locator("#find-input").waitFor({timeout:3000});
  await page.waitForFunction(() => document.querySelector("#find-scope").textContent === "主编辑区");
  assert.equal(await page.locator("#findbar").count(), 1);
  const mainBox = await search.boundingBox();
  assert.equal(mainBox.y, rightBox.y);
  assert.equal(mainBox.x, rightBox.x);
  await activePanel().locator(".rd-markdown").hover();
  await page.keyboard.press("Control+f");
  await page.waitForFunction(() => document.querySelector("#find-scope").textContent === "右侧阅读区");
  await page.locator("#editor .vditor-ir .vditor-reset").first().hover();
  await page.keyboard.press("F3");
  assert.equal(await page.locator("#find-scope").innerText(), "右侧阅读区");
  await page.locator("#find-next").click();
  assert.equal(await page.locator("#find-scope").innerText(), "右侧阅读区");
  assert.equal(await page.locator("#find-expand").isVisible(), false);
  await page.keyboard.press("Escape");
  assert.match(await activePanel().locator(".rd-markdown img").getAttribute("src"), /^doc:\/\/local\//);

  // Java code is highlighted and read-only, and reopening activates the same tab.
  await openRightFile(code);
  await activePanel().locator(".rd-code-view").waitFor();
  assert.equal(await activeTitle(), "Sample.java");
  await activePanel().locator(".rd-code-pre").click();
  await page.keyboard.press("Control+f");
  await page.waitForFunction(() => document.querySelector("#find-scope").textContent === "右侧阅读区");
  await search.fill("public class Sample");
  await page.waitForFunction(() => CSS.highlights.get("rd-current")?.size === 1);
  await search.press("Escape");
  assert.equal(await search.isVisible(), false);
  assert.match(await activePanel().locator(".rd-code-view").innerText(), /public class Sample/);
  assert.ok(await activePanel().locator(".rd-code-lines").innerText().then(text => text.split("\n").length >= 8));
  assert.ok(await activePanel().locator(".rd-code-pre .hljs-keyword").count() > 0, "Java keywords should be highlighted");
  const tabsBefore = await page.locator(".rd-tab").count();
  await openRightFile(code);
  await page.waitForTimeout(150);
  assert.equal(await page.locator(".rd-tab").count(), tabsBefore, "same file should not open duplicate tab");

  // Image and unsupported files.
  await openRightFile(image);
  await activePanel().locator(".rd-image-view img").waitFor();
  await page.waitForFunction(() => {
    const image = document.querySelector("#rightdock-panels .rd-panel:not([hidden]) .rd-image-view img");
    return image && image.complete && image.naturalWidth > 0;
  });
  await openRightFile(unknown);
  await activePanel().locator(".rd-message").waitFor();
  assert.match(await activePanel().locator(".rd-message").innerText(), /暂不支持/);

  // Existing sheet reader reused in the dock.
  await openRightFile(sheet);
  await activePanel().locator(".sheet").waitFor();
  assert.match(await activePanel().locator(".sheet").innerText(), /Alpha/);

  await activePanel().locator(".sheet td").first().click();
  await page.keyboard.press("Control+f");
  await search.fill("BeyondPage");
  await activePanel().getByText("BeyondPage").waitFor();
  await page.waitForFunction(() => CSS.highlights.get("rd-current")?.size === 1);
  await search.press("Escape");

  const pdf = await app.evaluate(async ({ BrowserWindow }, pages) => {
    const win = new BrowserWindow({show:false});
    const body = Array.from({ length: pages }, (_, index) =>
      `<h1 style="${index ? "break-before:page;" : ""}">PDF Sample ${index + 1}</h1><p>Body ${index + 1}</p>`).join("");
    await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(`<!doctype html><meta charset="utf-8">${body}`));
    const result = await win.webContents.printToPDF({});
    win.destroy();
    return result.toString("base64");
  }, 8);
  const pdfPath = path.join(docs, "search.pdf");
  fs.writeFileSync(pdfPath, Buffer.from(pdf,"base64"));
  await openRightFile(pdfPath);
  await activePanel().locator(".pdf-paper").first().click();
  await page.keyboard.press("Control+f");
  await search.fill("PDF Sample 8");
  await page.waitForFunction(() => CSS.highlights.get("rd-current")?.size === 1);
  assert.equal(await page.locator("#find-count").innerText(), "1/1");
  await activePanel().locator('.pdf-paper[data-page-number="8"] canvas').waitFor();
  await page.locator(".rd-tab.active .rd-tab-close").click();

  // Hide/show keeps tabs; closing all returns to Start.
  await page.click("#btn-rightdock");
  assert.equal(await page.locator("#rightdock").isHidden(), true);
  await page.click("#btn-rightdock");
  assert.equal(await page.locator("#rightdock").isVisible(), true);
  assert.equal(await page.locator(".rd-tab").count(), 5);
  const beforeMiddleClick = await page.evaluate(() => window.__appTest.getState());
  assert.equal(beforeMiddleClick.markdown, before.markdown);
  assert.equal(beforeMiddleClick.dirty, false, "main document should be clean before middle click");
  const activeId = await page.locator(".rd-tab.active").getAttribute("data-tab-id");
  const background = page.locator(".rd-tab:not(.active) .rd-tab-title").first();
  await background.click({ button: "right" });
  assert.equal(await page.locator(".rd-tab").count(), 5);
  await background.click({ button: "middle" });
  assert.equal(await page.locator(".rd-tab").count(), 4);
  assert.equal(await page.locator(".rd-tab.active").getAttribute("data-tab-id"), activeId);
  while (await page.locator(".rd-tab-close").count() > 1) {
    await page.locator(".rd-tab-close").first().click();
  }
  await page.locator(".rd-tab.active").click({ button: "middle" });
  await page.locator("#rightdock-start").waitFor();
  assert.equal(await page.locator(".rd-tab").count(), 0);
  assert.equal(await page.locator("#rightdock-start").isVisible(), true);

  const after = await page.evaluate(() => window.__appTest.getState());
  assert.equal(after.currentFilePath, before.currentFilePath, "right dock must not change the main editor document");
  assert.equal(after.markdown, before.markdown);
  assert.equal(after.dirty, false, "right dock must not dirty the main document");
  assert.deepEqual(errors, []);
  console.log("RIGHT DOCK FILE TESTS PASSED");
} finally {
  if (app) await app.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
