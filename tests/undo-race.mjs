import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-undo-"));
const file = path.join(tmp, "race.md");
const original = "# 撤销回归\n\n第一段正常内容，用于确认上方表格不会消失。\n\n| 字段 | 值 |\n| --- | --- |\n| A | 1 |\n| B | 2 |\n\n尾部\n";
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
  const key = page.keyboard;
  const root = page.locator("#editor .vditor-ir .vditor-reset").first();
  const state = () => page.evaluate(() => window.__appTest.getState());
  const markdown = async () => (await state()).markdown;
  const tableRows = () => root.locator("table tr").count();
  const tail = root.locator("p").filter({ hasText: "尾部" }).last();
  await tail.waitFor();
  // Let Vditor record the initial value in its undo stack before editing.
  await page.waitForTimeout(1100);
  const clean = await markdown();

  async function typeAtTail() {
    await tail.click();
    await key.press("End");
    await key.type(" abc");
  }
  async function expectClean(label) {
    assert.equal(await markdown(), clean, label + ": Markdown must match the original");
    assert.equal(await tableRows(), 3, label + ": table rows must remain intact");
    assert.equal((await state()).dirty, false, label + ": save state must be clean");
    assert.equal(await root.locator("h1").count(), 1, label + ": heading must remain intact");
  }

  // Undo before Vditor's 800ms history debounce finishes, then immediately redo.
  // Vditor 4.0.1 dropped the redo stack when that delayed snapshot arrived.
  await typeAtTail();
  assert.equal((await markdown()).trim(), clean.trimEnd() + " abc");
  await page.waitForTimeout(60);
  await key.press("Control+z");
  await page.waitForTimeout(300);
  await expectClean("undo before history timer");
  await key.press("Control+y");
  await page.waitForTimeout(300);
  assert.equal((await markdown()).trim(), clean.trimEnd() + " abc", "redo must restore the edit");
  assert.equal(await tableRows(), 3, "redo must keep the table intact");
  assert.equal((await state()).dirty, true, "redo must be dirty");
  await key.press("Control+z");
  await page.waitForTimeout(300);
  await expectClean("undo after redo");

  // The earliest possible undo must flush the pending edit instead of applying
  // it after undo and corrupting the redo snapshot.
  await typeAtTail();
  await key.press("Control+z");
  await page.waitForTimeout(300);
  await expectClean("immediate undo");
  await key.press("Control+y");
  await page.waitForTimeout(300);
  assert.equal((await markdown()).trim(), clean.trimEnd() + " abc", "immediate redo must restore the edit");
  await key.press("Control+z");
  await page.waitForTimeout(300);
  await expectClean("undo after immediate redo");

  await page.evaluate(() => window.__appTest.save());
  assert.equal(fs.readFileSync(file, "utf8"), original, "saving the undone document must not write intermediate edits");
  console.log("UNDO RACE TESTS PASSED");
} finally {
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
  await app.close();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
