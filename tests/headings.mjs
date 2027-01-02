import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-heading-"));
const file = path.join(tmp, "heading.md");
const original = "# Overview\n\nTail\n";
fs.writeFileSync(file, original);
const exe = process.env.APPTYPORA_TEST_EXE;
const app = await electron.launch({
  executablePath: exe || path.resolve("node_modules/electron/dist/electron.exe"),
  args: exe ? [] : ["."],
  env: {...process.env, APPTYPORA_TEST:"1", APPTYPORA_USER_DATA:path.join(tmp,"profile"), APPTYPORA_TEST_FILE:file}
});
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(8000);
  const root = page.locator("#editor .vditor-ir .vditor-reset").first();
  const key = page.keyboard;
  const first = root.locator("h1").first();
  const markdown = () => page.evaluate(() => window.__appTest.getState().markdown);
  await first.click();
  await key.press("End");
  await key.press("Enter");
  await key.type("# ");
  const blank = root.locator("h1").nth(1);
  const height = await blank.evaluate(h => h.getBoundingClientRect().height);
  await key.type("Requirement from Mastercard");
  assert.match(await markdown(), /# Requirement from Mastercard/);
  assert.ok(height >= (await first.boundingBox()).height - 1, "empty heading needs a full line box");
  await first.click();
  await key.press("Home");
  await key.press("Enter");
  assert.equal(await root.evaluate(el => el.firstElementChild.tagName), "P");
  await key.insertText("说明");
  assert.equal((await markdown()).trim(), "说明\n\n# Overview\n\n# Requirement from Mastercard\n\nTail");
  await page.evaluate(() => window.__appTest.save());
  await page.evaluate(f => window.__appTest.openFile(f), file);
  assert.equal(await root.locator("h1").count(), 2);
  assert.equal(await root.locator("p").first().innerText(), "说明");
  await first.click({position: {x:1, y:12}});
  await key.press("Enter");
  await key.type("Before");
  assert.equal((await markdown()).trim(), "说明\n\nBefore\n\n# Overview\n\n# Requirement from Mastercard\n\nTail");
  await page.evaluate(() => window.__appTest.save());

  const empty = path.join(tmp, "empty.md");
  fs.writeFileSync(empty, "");
  await page.evaluate(f => window.__appTest.openFile(f), empty);
  await root.click();
  await key.type("# ");
  await key.insertText("标题");
  await key.press("Enter");
  await key.type("## Second");
  await key.press("Enter");
  await key.type("Body");
  assert.equal((await markdown()).trim(), "# 标题\n\n## Second\n\nBody");
  const deferred = await root.evaluate(el => Array.from(el.children)
    .filter(block => getComputedStyle(block).contentVisibility !== "visible")
    .map(block => block.tagName));
  assert.deepEqual(deferred, [], "IR headings and body must stay laid out during typing");
  await first.click();
  await key.press("Home");
  await key.type("New");
  assert.equal((await markdown()).trim(), "# New标题\n\n## Second\n\nBody");
  await root.locator("h2").first().click();
  await key.press("Home");
  await key.press("Enter");
  await key.insertText("正文");
  assert.equal((await markdown()).trim(), "# New标题\n\n正文\n\n## Second\n\nBody");
  await page.evaluate(() => window.__appTest.save());
  console.log("HEADING TESTS PASSED");
} finally {
  await app.evaluate(({dialog}) => { dialog.showMessageBox = async () => ({ response: 1 }); });
  await app.close();
  fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5});
}
