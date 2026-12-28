import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-table-grow-"));
const file = path.join(tmp, "table-grow.md");
const profile = path.join(tmp, "profile");
const longText = "这是一段比较长的单元格内容，用来确认表格会自动换行，并且列宽调整后只有这一行因为内容变多而增高。再补充一些文字，让它至少占据多行。";
const original = [
  "# 表格撑宽",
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
    const cells = Array.from(table.rows[0].cells);
    return {
      tableWidth: table.getBoundingClientRect().width,
      clientWidth: table.clientWidth,
      scrollWidth: table.scrollWidth,
      columns: cells.map((cell) => cell.getBoundingClientRect().width),
    };
  });
}

async function storageKey(page) {
  return page.evaluate(() => Object.keys(localStorage).find((key) => key.startsWith("appTypora.table-layouts:")) || "");
}

let app = await launch();
let page = await app.firstWindow();
try {
  page.setDefaultTimeout(10000);
  await page.waitForFunction(() => !!window.__appTest);
  await page.waitForFunction(() => document.querySelector("#editor .vditor-ir .vditor-reset table"));

  const initial = await measure(page);
  assert.ok(initial.scrollWidth <= initial.clientWidth + 1, "auto-width table must not overflow");

  // Drag the boundary between column 0 and column 1 to the right. Column 1 ("x")
  // is already at its minimum width, so the drag widens column 0 and the table
  // must grow past the editor width instead of collapsing the neighbour.
  const cell = page.locator("#editor .vditor-ir .vditor-reset table tr").nth(1).locator("td").nth(0);
  const box = await cell.boundingBox();
  assert.ok(box, "table cell should have a bounding box");
  const startX = box.x + box.width - 1;
  const startY = box.y + box.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 200, startY, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(100);

  const grown = await measure(page);
  assert.ok(grown.columns[0] > initial.columns[0] + 150, "column 0 should become much wider");
  assert.ok(Math.abs(grown.columns[1] - initial.columns[1]) < 2, "column 1 stays at its minimum width");
  assert.ok(grown.scrollWidth > grown.clientWidth, "the table must overflow and scroll horizontally");
  assert.ok(Math.abs(grown.tableWidth - initial.tableWidth) < 2, "the table box keeps the editor width; its content scrolls");

  const key = await storageKey(page);
  assert.ok(key, "grown layout should be remembered locally");
  const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), key);
  assert.equal(stored.length, 1);
  assert.ok(Number.isFinite(stored[0].width) && stored[0].width > 0, "grown layout records an absolute width in em");
  assert.ok(Math.abs(stored[0].columns.reduce((sum, width) => sum + width, 0) - 100) < 0.01, "columns stay normalized fractions");
  console.log("PASS dragging past a column's minimum width grows the table and scrolls");

  // Reopen: the grown width must survive a restart and still overflow.
  await app.close();
  app = await launch();
  page = await app.firstWindow();
  page.setDefaultTimeout(10000);
  await page.waitForFunction(() => !!window.__appTest);
  await page.waitForFunction(() => document.querySelector("#editor .vditor-ir .vditor-reset table"));
  await page.waitForTimeout(250);
  const reopened = await measure(page);
  assert.ok(Math.abs(reopened.columns[0] - grown.columns[0]) < 2, "grown column width should survive a restart");
  assert.ok(reopened.scrollWidth > reopened.clientWidth, "the table should still scroll after a restart");
  console.log("PASS grown width is remembered per file across restarts");

  // Reset restores automatic (non-overflowing) layout.
  const tableButton = page.locator('#editor .vditor-toolbar button[data-type="app-table"]');
  await page.locator("#editor .vditor-ir .vditor-reset table tr").nth(1).locator("td").nth(0).click();
  await page.waitForFunction(() => {
    const button = document.querySelector('#editor .vditor-toolbar button[data-type="app-table"]');
    return !!button && !button.classList.contains("vditor-menu--disabled");
  });
  await tableButton.click();
  await page.locator("#context-menu").waitFor({ state: "visible" });
  await page.locator("#context-menu button").filter({ hasText: "重置列宽" }).click();
  await page.waitForTimeout(150);
  const reset = await measure(page);
  assert.ok(reset.scrollWidth <= reset.clientWidth + 1, "reset restores automatic non-overflowing layout");
  assert.equal(await storageKey(page), "", "reset clears the remembered layout");
  console.log("PASS reset restores automatic column widths");

  console.log("TABLE GROW TESTS PASSED");
} finally {
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); }).catch(() => {});
  await app.close().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
