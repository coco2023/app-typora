import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-table-width-"));
const file = path.join(tmp, "table-width.md");
const profile = path.join(tmp, "profile");
const longText = "这是一段比较长的单元格内容，用来确认表格会自动换行，并且列宽调整后只有这一行因为内容变多而增高。再补充一些文字，让它至少占据多行。反复说明内容不足以控制列宽。";
const original = [
  "# 表格列宽",
  "",
  "| 长文本列 | 短列 | 其他 |",
  "| :--- | :---: | ---: |",
  `| ${longText} | x | 第一行 |`,
  "| short | y | 第二行 |",
  "",
  "结尾",
  "",
].join("\n");
fs.writeFileSync(file, original);

function launch() {
  return electron.launch({
    executablePath: process.env.APPTYPORA_TEST_EXE || path.resolve("node_modules/electron/dist/electron.exe"),
    args: process.env.APPTYPORA_TEST_EXE ? [] : ["."],
    env: {
      ...process.env,
      APPTYPORA_TEST: "1",
      APPTYPORA_USER_DATA: profile,
      APPTYPORA_TEST_FILE: file,
    },
  });
}

async function measure(page) {
  return page.evaluate(() => {
    const table = document.querySelector("#editor .vditor-ir .vditor-reset table");
    const root = table.closest(".vditor-reset");
    const cells = Array.from(table.rows[0].cells);
    return {
      tableWidth: table.getBoundingClientRect().width,
      tableClientWidth: table.clientWidth,
      tableScrollWidth: table.scrollWidth,
      rootWidth: root.clientWidth,
      columns: cells.map((cell) => cell.getBoundingClientRect().width),
      rows: Array.from(table.rows).map((row) => row.getBoundingClientRect().height),
      whiteSpace: getComputedStyle(cells[0]).whiteSpace,
      minWidth: parseFloat(getComputedStyle(cells[0]).minWidth),
      markdown: window.__appTest.getState().markdown,
      dirty: window.__appTest.getState().dirty,
    };
  });
}

async function storageKey(page) {
  return page.evaluate(() => Object.keys(localStorage).find((key) => key.startsWith("appTypora.table-layouts:")) || "");
}

async function openTableMenu(page) {
  const tableButton = page.locator('#editor .vditor-toolbar button[data-type="app-table"]');
  await tableButton.click();
  await page.locator("#context-menu").waitFor({ state: "visible" });
  return page.locator("#context-menu");
}

let app = await launch();
let page = await app.firstWindow();
const errors = [];
try {
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.waitForFunction(() => !!window.__appTest);
  const root = page.locator("#editor .vditor-ir .vditor-reset").first();
  const table = root.locator("table");
  await table.waitFor();

  const initial = await measure(page);
  assert.equal(initial.whiteSpace, "normal", "cells should wrap instead of using nowrap");
  assert.ok(initial.minWidth >= 60, "cells should declare a readable minimum width");
  assert.ok(initial.columns.every((width) => width >= initial.minWidth - 1), "short columns must not collapse below the minimum");
  assert.ok(initial.tableWidth <= initial.rootWidth + 1, "table must stay within the editor width");
  assert.ok(initial.tableScrollWidth <= initial.tableClientWidth + 1, "table must not overflow its own scroll area");
  assert.ok(initial.rows[1] > initial.rows[2] + 20, "rows should keep independent content-driven heights");
  assert.equal(initial.dirty, false);

  const tableButton = page.locator('#editor .vditor-toolbar button[data-type="app-table"]');
  await table.locator("tr").nth(1).locator("td").nth(0).click();
  await page.waitForFunction(() => {
    const button = document.querySelector('#editor .vditor-toolbar button[data-type="app-table"]');
    return !!button && !button.classList.contains("vditor-menu--disabled");
  });
  let menu = await openTableMenu(page);
  assert.equal(await menu.locator("button").filter({ hasText: "重置列宽" }).count(), 0, "auto-width tables should not show a reset item");
  await page.keyboard.press("Escape");
  await page.locator("#context-menu").waitFor({ state: "hidden" });

  const cell = table.locator("tr").nth(1).locator("td").nth(0);
  const box = await cell.boundingBox();
  assert.ok(box, "table cell should have a bounding box");
  const startX = box.x + box.width - 1;
  const startY = box.y + box.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  // Drag far enough to shrink the long-text column across a line-wrap boundary
  // so its row is guaranteed to grow taller regardless of font metrics.
  await page.mouse.move(startX - 300, startY, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction((beforeWidth) => {
    const table = document.querySelector("#editor .vditor-ir .vditor-reset table");
    const cell = table?.rows?.[0]?.cells?.[0];
    return !!cell && cell.getBoundingClientRect().width < beforeWidth - 40;
  }, initial.columns[0]);
  await page.waitForTimeout(100);

  const resized = await measure(page);
  assert.equal(resized.dirty, false, "resizing must not mark the document dirty");
  assert.equal(resized.markdown, initial.markdown, "resizing must not change Markdown content");
  assert.ok(Math.abs(resized.tableWidth - initial.tableWidth) < 2, "table keeps its width");
  assert.ok(Math.abs((resized.columns[0] + resized.columns[1]) - (initial.columns[0] + initial.columns[1])) < 2,
    "adjacent columns exchange width");
  assert.ok(resized.columns[0] < initial.columns[0] - 60, "dragged column should become narrower");
  assert.ok(resized.columns[1] > initial.columns[1] + 60, "neighbouring column should become wider");
  assert.ok(Math.abs(resized.columns[2] - initial.columns[2]) < 2, "other columns keep their width");
  assert.ok(resized.rows[1] > initial.rows[1], "only the row with the affected long cell should grow taller");
  assert.ok(Math.abs(resized.rows[2] - initial.rows[2]) < 1, "other rows must keep their own height");

  const key = await storageKey(page);
  assert.ok(key, "resized table layout should be remembered locally");
  const stored = await page.evaluate((storageName) => JSON.parse(localStorage.getItem(storageName) || "[]"), key);
  assert.equal(stored.length, 1);
  assert.equal(stored[0].columns.length, 3);
  assert.ok(Math.abs(stored[0].columns.reduce((sum, width) => sum + width, 0) - 100) < 0.01);

  await table.locator("tr").nth(1).locator("td").nth(0).click();
  menu = await openTableMenu(page);
  assert.equal(await menu.locator("button").filter({ hasText: "重置列宽" }).count(), 1, "custom-width tables should expose a reset item");
  await page.keyboard.press("Escape");
  await page.locator("#context-menu").waitFor({ state: "hidden" });
  console.log("PASS wrapping, minimum column width, and independent row heights");

  await app.close();
  app = await launch();
  page = await app.firstWindow();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.waitForFunction(() => !!window.__appTest);
  const reopenedRoot = page.locator("#editor .vditor-ir .vditor-reset").first();
  await reopenedRoot.locator("table").waitFor();
  await page.waitForTimeout(250);
  const reopened = await measure(page);
  assert.ok(Math.abs(reopened.columns[0] - resized.columns[0]) < 2, "column width should survive an app restart");
  assert.ok(Math.abs(reopened.columns[1] - resized.columns[1]) < 2, "neighbouring width should survive an app restart");
  assert.ok(Math.abs(reopened.rows[1] - resized.rows[1]) < 2, "row height should follow the restored width");
  console.log("PASS column widths are remembered per file across restarts");

  const reopenedTable = reopenedRoot.locator("table");
  await reopenedTable.locator("tr").nth(1).locator("td").nth(0).click();
  await page.waitForFunction(() => {
    const button = document.querySelector('#editor .vditor-toolbar button[data-type="app-table"]');
    return !!button && !button.classList.contains("vditor-menu--disabled");
  });
  menu = await openTableMenu(page);
  await menu.locator("button").filter({ hasText: "重置列宽" }).click();
  await page.locator("#context-menu").waitFor({ state: "hidden" });
  await page.waitForTimeout(150);
  const reset = await measure(page);
  assert.ok(Math.abs(reset.columns[0] - initial.columns[0]) < 2, "reset should restore the automatic column widths");
  assert.equal(await storageKey(page), "", "reset should clear the remembered layout");
  assert.equal(reset.dirty, false, "reset should not mark the document dirty");
  console.log("PASS reset restores automatic column widths");

  assert.deepEqual(errors, []);
  console.log("TABLE WIDTH TESTS PASSED");
} finally {
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); }).catch(() => {});
  await app.close().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
