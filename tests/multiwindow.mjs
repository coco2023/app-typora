import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-typora-windows-"));
const profile = path.join(tmp, "profile");
const alpha = path.join(tmp, "alpha");
const beta = path.join(tmp, "beta");
const shared = path.join(alpha, "shared.md");
const sharedOriginal = [
  "# Shared",
  "",
  ...Array.from({ length: 8 }, (_, i) => [
    `## Sec${i + 1}`,
    "",
    ...Array.from({ length: 12 }, (__, j) => `paragraph ${i + 1}-${j}`),
  ].join("\n\n")),
  "",
].join("\n\n");
const packagedExe = process.env.APPTYPORA_TEST_EXE;
const electronExe = packagedExe || path.resolve("node_modules/electron/dist/electron.exe");
const launchArgs = packagedExe ? [] : ["."];
let app;

async function ready(page) {
  page.setDefaultTimeout(20000);
  await page.waitForSelector("#editor .vditor-ir .vditor-reset", { timeout: 20000 });
  await page.waitForFunction(() => !!window.__appTest);
  await page.waitForTimeout(700);
}

async function state(page) {
  return page.evaluate(() => window.__appTest.getState());
}

async function bodyMetrics(page, mode = "ir") {
  return page.evaluate((mode) => {
    const root = mode === "source"
      ? document.querySelector("#editor .vditor-sv")
      : document.querySelector("#editor .vditor-ir .vditor-reset");
    const style = getComputedStyle(root);
    const padLeft = parseFloat(style.paddingLeft);
    const padRight = parseFloat(style.paddingRight);
    const rect = root.getBoundingClientRect();
    const left = rect.left + (root.clientLeft || 0);
    return {
      content: root.clientWidth - padLeft - padRight,
      center: left + root.clientWidth / 2,
      available: root.clientWidth,
      padLeft,
      padRight,
      desired: window.__appTest.getState().settings.editorWidth,
      hidden: document.querySelector("#editor-width-controls").hidden,
      dirty: window.__appTest.getState().dirty,
      fontSize: window.__appTest.getState().settings.fontSize,
    };
  }, mode);
}

async function dragEdge(page, side, deltaX) {
  await page.waitForTimeout(120);
  const name = side === "left" ? "#editor-width-left" : "#editor-width-right";
  const box = await page.locator(name).boundingBox();
  assert.ok(box, "width edge should be visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + deltaX, y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(180);
}

function near(actual, expected, label, tolerance = 2) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} vs ${expected}`);
}

try {
  fs.mkdirSync(path.join(alpha, "sub"), { recursive: true });
  fs.mkdirSync(beta, { recursive: true });
  fs.writeFileSync(path.join(alpha, "sub", "leaf.md"), "# Leaf\n");
  fs.writeFileSync(path.join(alpha, "alpha.md"), "# Alpha\n");
  fs.writeFileSync(path.join(alpha, "note.txt"), "line one\nline two\nline three\n");
  fs.writeFileSync(shared, sharedOriginal);
  fs.writeFileSync(path.join(beta, "beta.md"), "# Beta\n");

  app = await electron.launch({
    executablePath: electronExe,
    args: launchArgs,
    env: {
      ...process.env,
      APPTYPORA_TEST: "1",
      APPTYPORA_TEST_INSTANCE_LOCK: "1",
      APPTYPORA_USER_DATA: profile,
    },
  });
  const a = await app.firstWindow();
  await ready(a);
  const originalA = await state(a);
  assert.equal(originalA.isPrimaryWindow, true);
  assert.equal(await a.locator(".workspace-root").count(), 0);
  await a.evaluate(dir => window.__appTest.openFolder(dir), alpha);
  await a.waitForSelector("#file-tree .workspace-root");

  const bPromise = app.waitForEvent("window");
  await a.keyboard.press("Control+Shift+N");
  const b = await bPromise;
  await ready(b);
  assert.equal((await state(a)).isPrimaryWindow, true);
  assert.equal((await state(b)).isPrimaryWindow, false);
  assert.equal(app.windows().length, 2);
  assert.equal((await state(a)).currentFilePath, originalA.currentFilePath);
  assert.equal((await state(a)).dirty, originalA.dirty);
  await b.waitForFunction(() => document.querySelectorAll(".workspace-root").length === 1);
  assert.deepEqual(await b.locator(".workspace-root .tree-label").allTextContents(), ["alpha"]);
  assert.equal(await b.locator(".workspace-root .tree-node.expanded").count(), 0);

  await a.evaluate(() => window.__appTest.setTheme("sepia"));
  await b.waitForFunction(() => document.documentElement.dataset.theme === "sepia");
  assert.equal(await a.evaluate(() => document.documentElement.dataset.theme), "sepia");

  await a.locator("#file-tree .workspace-root .tree-row").first().click();
  await a.waitForSelector("#file-tree .tree-label:text-is('sub')");
  await a.locator("#file-tree .tree-label:text-is('sub')").click();
  await a.waitForSelector("#file-tree .tree-label:text-is('leaf.md')");
  assert.ok(await a.locator("#file-tree .tree-node.expanded").count() >= 2);
  await b.waitForTimeout(250);
  assert.equal(await b.locator("#file-tree .tree-node.expanded").count(), 0);

  await a.evaluate(dir => window.__appTest.openFolder(dir), beta);
  await b.waitForFunction(() => document.querySelectorAll(".workspace-root").length === 2);
  assert.deepEqual(await b.locator(".workspace-root .tree-label").allTextContents(), ["alpha", "beta"]);
  assert.equal(await b.locator(".workspace-root .tree-node.expanded").count(), 0);

  await b.bringToFront();
  assert.equal(await b.locator("#editor-width-controls").isHidden(), false);
  const initial = await bodyMetrics(b);
  near(initial.content, Math.min(820, initial.available - 48), "initial body width");
  assert.equal(initial.dirty, false);

  await b.locator("#sidebar-toggle").click();
  await sleep(350);
  assert.equal(await a.locator("#sidebar").evaluate(el => el.classList.contains("collapsed")), false);
  const wide = await bodyMetrics(b);
  near(wide.content, 820, "body width with hidden sidebar");
  assert.equal(wide.desired, 820);
  await dragEdge(b, "right", 40);
  const wider = await bodyMetrics(b);
  near(wider.content, 900, "body width after dragging outward");
  near(wider.center, wide.center, "body center after dragging");
  assert.equal(wider.desired, 900);
  assert.equal(wider.dirty, false);
  assert.equal(wider.fontSize, wide.fontSize);

  await b.locator("#sidebar-toggle").click();
  await sleep(350);
  const narrow = await bodyMetrics(b);
  near(narrow.content, narrow.available - 48, "body width fitted to sidebar");
  assert.equal(narrow.desired, 900);
  await b.locator("#sidebar-toggle").click();
  await sleep(350);
  const restored = await bodyMetrics(b);
  near(restored.content, 900, "body width restored after sidebar collapsed");
  near(restored.center, wide.center, "body center after sidebar restore");

  await dragEdge(b, "right", -300);
  const minimum = await bodyMetrics(b);
  near(minimum.content, 480, "minimum body width");
  assert.equal(minimum.desired, 480);
  await b.locator("#editor-width-left").dblclick();
  await sleep(200);
  const reset = await bodyMetrics(b);
  near(reset.content, 820, "double-click resets body width");
  assert.equal(reset.desired, 820);
  await dragEdge(b, "right", -50);
  const custom = await bodyMetrics(b);
  near(custom.content, 720, "custom body width");
  assert.equal(custom.desired, 720);

  await b.evaluate(() => window.__appTest.setMode("source"));
  await b.waitForTimeout(400);
  const source = await bodyMetrics(b, "source");
  assert.equal(source.hidden, false);
  near(source.content, 720, "source mode body width");
  await b.evaluate(() => window.__appTest.setMode("split"));
  await b.waitForTimeout(400);
  assert.equal(await b.locator("#editor-width-controls").isHidden(), true);
  await b.evaluate(() => window.__appTest.setMode("ir"));
  await b.waitForTimeout(400);
  assert.equal(await b.locator("#editor-width-controls").isHidden(), false);
  assert.equal((await state(a)).settings.editorWidth, 820);

  const cPromise = app.waitForEvent("window");
  await b.keyboard.press("Control+Shift+N");
  const c = await cPromise;
  await ready(c);
  assert.equal((await state(c)).isPrimaryWindow, false);
  assert.equal((await state(c)).settings.editorWidth, 720);
  assert.deepEqual(await c.locator(".workspace-root .tree-label").allTextContents(), ["alpha", "beta"]);
  assert.equal(await c.locator(".workspace-root .tree-node.expanded").count(), 0);
  await c.evaluate(file => window.__appTest.openFile(file), path.join(alpha, "note.txt"));
  await c.waitForFunction(() => window.__appTest.getState().currentFilePath?.endsWith("note.txt"));
  await c.waitForTimeout(400);
  assert.equal(await c.locator("#editor-width-controls").isHidden(), false);
  assert.equal((await state(c)).settings.editorWidth, 720);

  await a.bringToFront();
  await a.evaluate(file => window.__appTest.openFile(file), shared);
  await a.waitForFunction(() => window.__appTest.getState().currentFilePath?.endsWith("shared.md"));
  await a.waitForTimeout(400);
  const dPromise = app.waitForEvent("window");
  await a.locator("#file-tree .tree-label:text-is('shared.md')").click({ button: "right" });
  await a.locator("#context-menu").getByText("在新窗口中打开", { exact: true }).waitFor();
  await a.locator("#context-menu").getByText("在新窗口中打开", { exact: true }).click();
  const d = await dPromise;
  await ready(d);
  await d.bringToFront();
  await d.waitForFunction(() => window.__appTest.getState().currentFilePath?.endsWith("shared.md"));
  await d.waitForFunction(() => window.__appTest.getState().markdown.includes("Sec4"));
  await d.waitForFunction(() => document.querySelectorAll("#editor .vditor-ir h2").length >= 8);
  await d.waitForTimeout(500);
  assert.equal((await state(d)).readOnly, true);
  assert.match(await d.locator("#doc-title").textContent(), /shared\.md \[只读\]/);
  assert.equal(await d.locator("#editor .vditor-ir .vditor-reset").getAttribute("contenteditable"), "false");
  assert.equal(await d.locator("#btn-save").isHidden(), true);
  assert.equal(await d.locator("#find-expand").isHidden(), true);
  assert.equal(await d.locator("#editor-width-controls").isHidden(), false);
  await assert.rejects(d.evaluate(file => window.api.writeFile(file, "blocked"), shared), /只读/);
  const dWidth = (await state(d)).settings.editorWidth;

  const scrollBefore = await d.evaluate(() => {
    const root = document.querySelector("#editor .vditor-ir .vditor-reset");
    const heading = Array.from(root.querySelectorAll("h2")).find(item => item.textContent.includes("Sec4"));
    root.scrollTop += heading.getBoundingClientRect().top - root.getBoundingClientRect().top - 20;
    return heading.getBoundingClientRect().top - root.getBoundingClientRect().top;
  });
  const savedContent = "# Inserted at top\n\nnew introduction\n\n" + sharedOriginal;
  await a.evaluate(({ file, content }) => window.api.writeFile(file, content), { file: shared, content: savedContent });
  await d.waitForFunction(() => window.__appTest.getState().markdown.includes("Inserted at top"));
  await d.waitForTimeout(600);
  const scrollAfter = await d.evaluate(() => {
    const root = document.querySelector("#editor .vditor-ir .vditor-reset");
    const heading = Array.from(root.querySelectorAll("h2")).find(item => item.textContent.includes("Sec4"));
    return heading.getBoundingClientRect().top - root.getBoundingClientRect().top;
  });
  near(scrollAfter, scrollBefore, "read-only window keeps current section");
  assert.equal((await state(d)).readOnly, true);
  assert.equal((await state(d)).settings.editorWidth, dWidth);
  assert.equal(await a.locator("#doc-title").textContent(), "shared.md");

  await a.close();
  await sleep(500);
  assert.equal(app.windows().length, 3);
  await d.evaluate(file => window.__appTest.openFile(file), shared);
  await d.waitForFunction(() => !window.__appTest.getState().readOnly);
  assert.equal(await d.locator("#doc-title").textContent(), "shared.md");

  const ePromise = app.waitForEvent("window");
  await d.locator("#recent-list .recent-item").first().click({ button: "right" });
  await d.locator("#context-menu").getByText("在新窗口中打开", { exact: true }).waitFor();
  await d.locator("#context-menu").getByText("在新窗口中打开", { exact: true }).click();
  const e = await ePromise;
  await ready(e);
  await e.waitForFunction(() => window.__appTest.getState().currentFilePath?.endsWith("shared.md"));
  await e.waitForTimeout(400);
  assert.equal((await state(e)).readOnly, true);

  const fPromise = app.waitForEvent("window");
  const launchEnv = { ...process.env, APPTYPORA_TEST: "1", APPTYPORA_TEST_INSTANCE_LOCK: "1", APPTYPORA_USER_DATA: profile };
  delete launchEnv.ELECTRON_RUN_AS_NODE;
  const second = spawn(electronExe, launchArgs, { cwd: process.cwd(), env: launchEnv, stdio: "ignore" });
  const [exitCode] = await once(second, "exit");
  assert.equal(exitCode, 0);
  const f = await fPromise;
  await ready(f);
  assert.equal((await state(f)).isPrimaryWindow, false);

  async function makeDirty(page, text) {
    await page.bringToFront();
    await page.locator("#editor .vditor-ir .vditor-reset").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(text);
    await page.waitForFunction(() => window.__appTest.getState().dirty, null, { timeout: 5000 });
  }

  await makeDirty(b, " B!");
  await makeDirty(c, " C!");
  await app.evaluate(({ dialog }) => {
    let index = 0;
    dialog.showMessageBox = async () => ({ response: index++ === 0 ? 1 : 2, checkboxChecked: false });
    return true;
  });
  await app.evaluate(({ app }) => { app.quit(); return true; });
  await sleep(1000);
  assert.equal(app.windows().length, 5);
  assert.equal((await state(b)).dirty, true);
  assert.equal((await state(c)).dirty, true);

  await makeDirty(d, " QUIT");
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async (window) => ({
      response: window && window.getTitle().includes("shared.md") ? 0 : 1,
      checkboxChecked: false,
    });
    return true;
  });
  let closed = false;
  const closeEvent = new Promise(resolve => app.once("close", () => { closed = true; resolve(); }));
  app.evaluate(({ app }) => { app.quit(); return true; }).catch(() => {});
  await Promise.race([closeEvent, sleep(15000).then(() => { throw new Error("application did not quit"); })]);
  assert.equal(closed, true);
  assert.match(fs.readFileSync(shared, "utf8"), /QUIT/);
  console.log("MULTI-WINDOW TESTS PASSED");
} finally {
  if (app) {
    try { await app.evaluate(({ app }) => { app.exit(0); return true; }); } catch {}
    await app.close().catch(() => {});
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
