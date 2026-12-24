import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-table-edit-"));
const file = path.join(tmp, "table.md");
const original = [
  "前言",
  "",
  "| 名称 | 地址 | 状态 |",
  "| :--- | :---: | ---: |",
  "| A | 前后 | OK |",
  "| B | 中间 | NG |",
  "| C | 末尾 | DONE |",
  "",
  "文末",
  "",
].join("\n");
const originalRows = [
  ["名称", "地址", "状态"],
  ["A", "前后", "OK"],
  ["B", "中间", "NG"],
  ["C", "末尾", "DONE"],
];
fs.writeFileSync(file, original);
const app = await electron.launch({
  executablePath: process.env.APPTYPORA_TEST_EXE || path.resolve("node_modules/electron/dist/electron.exe"),
  args: process.env.APPTYPORA_TEST_EXE ? [] : ["."],
  env: {
    ...process.env,
    APPTYPORA_TEST: "1",
    APPTYPORA_USER_DATA: path.join(tmp, "profile"),
    APPTYPORA_TEST_FILE: file,
  },
});
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.waitForFunction(() => !!window.__appTest);
  const root = page.locator("#editor .vditor-ir .vditor-reset").first();
  const menu = page.locator("#context-menu");
  const tableButton = page.locator('#editor .vditor-toolbar button[data-type="app-table"]');
  await root.locator("table").waitFor();

  const state = () => page.evaluate(() => window.__appTest.getState());
  const markdown = () => page.evaluate(() => window.__appTest.getState().markdown);
  const rows = () => root.locator("table").evaluate((table) => Array.from(table.rows).map((row) =>
    Array.from(row.cells).map((cell) => cell.textContent.trim())));
  const aligns = () => root.locator("table").evaluate((table) => Array.from(table.rows).map((row) =>
    Array.from(row.cells).map((cell) => cell.getAttribute("align"))));
  const buttonDisabled = () => tableButton.evaluate((button) => button.classList.contains("vditor-menu--disabled"));
  const menuLabels = () => menu.locator("button").allTextContents();

  async function waitButtonDisabled(disabled) {
    await page.waitForFunction((wantDisabled) => {
      const button = document.querySelector('#editor .vditor-toolbar button[data-type="app-table"]');
      return !!button && button.classList.contains("vditor-menu--disabled") === wantDisabled;
    }, disabled);
  }

  async function reset() {
    if (!(await menu.isHidden())) await page.keyboard.press("Escape");
    fs.writeFileSync(file, original);
    await page.evaluate((target) => window.__appTest.openFile(target), file);
    await root.locator("table").waitFor();
    await page.waitForFunction(() => !window.__appTest.getState().dirty);
    await waitButtonDisabled(true);
  }

  async function select(row, col) {
    await root.locator("table tr").nth(row).locator("th,td").nth(col).click();
    await waitButtonDisabled(false);
  }

  async function toolbarAction(label) {
    await tableButton.click();
    await menu.waitFor({ state: "visible" });
    await menu.locator("button").filter({ hasText: label }).click();
    await menu.waitFor({ state: "hidden" });
    await page.waitForTimeout(120);
  }

  async function contextAction(row, col, label) {
    await root.locator("table tr").nth(row).locator("th,td").nth(col).click({ button: "right" });
    await menu.waitFor({ state: "visible" });
    await menu.locator("button").filter({ hasText: label }).click();
    await menu.waitFor({ state: "hidden" });
    await page.waitForTimeout(120);
  }

  async function undo() {
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(300);
  }

  async function redo() {
    await page.keyboard.press("Control+y");
    await page.waitForTimeout(300);
  }

  async function waitUndoEnabled() {
    await page.waitForFunction(() => {
      const button = document.querySelector('#editor .vditor-toolbar [data-type="undo"]');
      return !!button && !button.classList.contains("vditor-menu--disabled");
    });
  }

  // 1. A table-aware toolbar action is available only while the caret is in a table.
  await reset();
  assert.equal(await buttonDisabled(), true, "table actions should start disabled");
  assert.equal(await tableButton.getAttribute("data-type"), "app-table");
  await select(1, 1);
  assert.equal(await buttonDisabled(), false, "table actions should activate inside a table");
  await tableButton.click();
  await menu.waitFor({ state: "visible" });
  assert.deepEqual(await menuLabels(), [
    "在上方插入行", "在下方插入行", "在左侧插入列", "在右侧插入列",
    "删除整行", "删除整列", "删除表格",
  ]);
  assert.equal(await menu.locator(".danger").count(), 1, "delete table should be marked dangerous");
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  await root.locator("p").filter({ hasText: "前言" }).click();
  await waitButtonDisabled(true);
  assert.equal(await tableButton.textContent(), "", "custom toolbar button should stay compact");
  console.log("PASS table actions are contextual and labelled");

  // 2. Insert rows and columns around the current cell, preserving other data and alignment.
  await reset();
  await select(2, 1);
  await toolbarAction("在上方插入行");
  assert.deepEqual(await rows(), [
    originalRows[0], originalRows[1], ["", "", ""], originalRows[2], originalRows[3],
  ]);
  assert.deepEqual(await aligns(), [
    ["left", "center", "right"], ["left", "center", "right"], ["left", "center", "right"],
    ["left", "center", "right"], ["left", "center", "right"],
  ]);
  const insertedCaret = await page.evaluate(() => {
    const range = getSelection().getRangeAt(0);
    const element = range.startContainer.nodeType === Node.ELEMENT_NODE
      ? range.startContainer : range.startContainer.parentElement;
    const cell = element.closest("td,th");
    const row = cell.parentElement;
    const table = cell.closest("table");
    return { row: Array.from(table.rows).indexOf(row), col: Array.from(row.cells).indexOf(cell) };
  });
  assert.deepEqual(insertedCaret, { row: 2, col: 1 }, "caret should move into the inserted row");
  await page.keyboard.type("新");
  await page.waitForTimeout(250);
  assert.equal((await rows())[2][1], "新", "inserted row should be editable");
  assert.equal((await state()).dirty, true);

  await reset();
  await select(1, 1);
  await toolbarAction("在下方插入行");
  assert.deepEqual(await rows(), [originalRows[0], originalRows[1], ["", "", ""], originalRows[2], originalRows[3]]);

  await reset();
  await select(0, 1);
  await tableButton.click();
  await menu.waitFor({ state: "visible" });
  assert.equal(await menu.locator("button").filter({ hasText: "在上方插入行" }).isDisabled(), true);
  await menu.locator("button").filter({ hasText: "在下方插入行" }).click();
  await menu.waitFor({ state: "hidden" });
  assert.deepEqual(await rows(), [originalRows[0], ["", "", ""], originalRows[1], originalRows[2], originalRows[3]]);

  await reset();
  await select(1, 1);
  await toolbarAction("在右侧插入列");
  assert.deepEqual(await rows(), [
    ["名称", "地址", "", "状态"], ["A", "前后", "", "OK"],
    ["B", "中间", "", "NG"], ["C", "末尾", "", "DONE"],
  ]);
  assert.deepEqual((await aligns())[0], ["left", "center", "center", "right"]);

  await reset();
  await select(0, 0);
  await toolbarAction("在左侧插入列");
  assert.deepEqual(await rows(), [
    ["", "名称", "地址", "状态"], ["", "A", "前后", "OK"],
    ["", "B", "中间", "NG"], ["", "C", "末尾", "DONE"],
  ]);
  console.log("PASS insert row and column operations");

  // 3. Delete the current row or column, and promote the next row when the header is removed.
  await reset();
  await select(2, 1);
  await toolbarAction("删除整行");
  assert.deepEqual(await rows(), [originalRows[0], originalRows[1], originalRows[3]]);
  assert.equal((await state()).dirty, true);

  await reset();
  await select(2, 1);
  await toolbarAction("删除整列");
  assert.deepEqual(await rows(), [
    ["名称", "状态"], ["A", "OK"], ["B", "NG"], ["C", "DONE"],
  ]);
  assert.deepEqual(await aligns(), [["left", "right"], ["left", "right"], ["left", "right"], ["left", "right"]]);

  await reset();
  await select(0, 1);
  await toolbarAction("删除整行");
  assert.deepEqual(await rows(), [originalRows[1], originalRows[2], originalRows[3]]);
  assert.deepEqual(await root.locator("table thead th").allTextContents(), ["A", "前后", "OK"]);
  assert.match(await markdown(), /\n\| A \| 前后\s+\|\s+OK \|\n\| :- \|\s+:--:\s+\|\s+---: \|/);
  console.log("PASS delete row, column and header promotion");

  // 4. Undo/redo restores structural edits, including restoring a whole deleted table.
  await reset();
  await select(2, 1);
  await toolbarAction("删除整行");
  // Undo before Vditor's delayed snapshot timer fires should flush the pending edit.
  await undo();
  await page.waitForFunction(() => !window.__appTest.getState().dirty);
  assert.deepEqual(await rows(), originalRows);
  await redo();
  assert.deepEqual(await rows(), [originalRows[0], originalRows[1], originalRows[3]]);

  await reset();
  await select(2, 1);
  await toolbarAction("删除整列");
  await waitUndoEnabled();
  await undo();
  await page.waitForFunction(() => !window.__appTest.getState().dirty);
  assert.deepEqual(await rows(), originalRows);
  assert.deepEqual((await aligns())[0], ["left", "center", "right"]);

  await reset();
  await select(1, 0);
  await toolbarAction("删除表格");
  assert.equal(await root.locator("table").count(), 0);
  const afterDelete = await markdown();
  assert.ok(afterDelete.includes("前言") && afterDelete.includes("文末"), "surrounding text must remain");
  assert.ok(!afterDelete.includes("名称") && !afterDelete.includes("| A"), "only the table should be removed");
  await waitUndoEnabled();
  await undo();
  await page.waitForFunction(() => !window.__appTest.getState().dirty);
  assert.deepEqual(await rows(), originalRows, "undo should restore the deleted table");
  assert.deepEqual((await aligns())[0], ["left", "center", "right"]);
  await redo();
  assert.equal(await root.locator("table").count(), 0, "redo should delete the table again");
  console.log("PASS undo/redo for table deletion");

  // 4b. Removing the last data row leaves a valid header-only table; the last column removes the table.
  await reset();
  await select(3, 1);
  await toolbarAction("删除整行");
  await toolbarAction("删除整行");
  await toolbarAction("删除整行");
  assert.deepEqual(await rows(), [originalRows[0]]);
  await waitButtonDisabled(false);
  await toolbarAction("删除整行");
  assert.equal(await root.locator("table").count(), 0);
  assert.ok((await markdown()).includes("前言") && (await markdown()).includes("文末"));

  const singleColumn = "| 唯一 |\n| --- |\n| x |\n\n结尾\n";
  fs.writeFileSync(file, singleColumn);
  await page.evaluate((target) => window.__appTest.openFile(target), file);
  await root.locator("table").waitFor();
  await page.waitForFunction(() => !window.__appTest.getState().dirty);
  await select(1, 0);
  await tableButton.click();
  await menu.waitFor({ state: "visible" });
  assert.match(await menu.locator("button").filter({ hasText: "删除整列" }).getAttribute("title"), /仅剩一列/);
  await menu.locator("button").filter({ hasText: "删除整列" }).click();
  await menu.waitFor({ state: "hidden" });
  assert.equal(await root.locator("table").count(), 0);
  assert.ok((await markdown()).includes("结尾"));
  console.log("PASS last-row and last-column table degradation");

  // 5. Right-click context menu works for the clicked cell even when selection was elsewhere.
  await reset();
  await root.locator("p").filter({ hasText: "前言" }).click();
  await contextAction(2, 1, "删除整列");
  assert.deepEqual(await rows(), [["名称", "状态"], ["A", "OK"], ["B", "NG"], ["C", "DONE"]]);
  await reset();
  await root.locator("table tr").nth(0).locator("th").nth(1).click({ button: "right" });
  await menu.waitFor({ state: "visible" });
  assert.equal(await menu.locator("button").filter({ hasText: "在上方插入行" }).isDisabled(), true);
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  console.log("PASS right-click table context menu");

  // 6. The operations are saved as ordinary GFM and reload with the same structure.
  await reset();
  await select(2, 1);
  await toolbarAction("删除整行");
  const saveResult = await page.evaluate(() => window.__appTest.save());
  assert.ok(saveResult !== false, "save should report success");
  await page.waitForFunction(() => !window.__appTest.getState().dirty);
  const saved = fs.readFileSync(file, "utf8");
  assert.ok(!saved.includes("| B    | 中间 |"), "deleted row must not be written to disk");
  assert.ok(saved.includes("| A    | 前后 |"), "remaining rows must be written to disk");
  await page.evaluate((target) => window.__appTest.openFile(target), file);
  await root.locator("table").waitFor();
  assert.deepEqual(await rows(), [originalRows[0], originalRows[1], originalRows[3]]);
  assert.equal((await state()).dirty, false);
  console.log("PASS table edits save and reload");

  // 7. Leaving table editing hides the action affordance without touching the document.
  await reset();
  await select(1, 1);
  await page.evaluate(() => window.__appTest.setMode("source"));
  await waitButtonDisabled(true);
  await page.evaluate(() => window.__appTest.setMode("ir"));
  await root.locator("p").filter({ hasText: "前言" }).click();
  await waitButtonDisabled(true);
  await select(1, 1);
  await waitButtonDisabled(false);
  await page.evaluate(() => window.__appTest.setMode("source"));
  await waitButtonDisabled(true);
  await page.evaluate(() => window.__appTest.setMode("ir"));
  assert.deepEqual(await rows(), originalRows);
  console.log("PASS table actions only in instant-render editing mode");

  assert.deepEqual(errors, []);
  console.log("TABLE EDIT TESTS PASSED");
} finally {
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
  await app.close();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
