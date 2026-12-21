import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "app-typora-test-"));
const docsDir = path.join(tmpRoot, "docs");
const userDataDir = path.join(tmpRoot, "user-data");
fs.mkdirSync(path.join(docsDir, "assets"), { recursive: true });
fs.mkdirSync(path.join(docsDir, "notes"), { recursive: true });
fs.mkdirSync(userDataDir, { recursive: true });
fs.copyFileSync(path.join(root, "assets", "icon.png"), path.join(docsDir, "assets", "sample.png"));
fs.writeFileSync(path.join(docsDir, "notes", "other.md"), "# 另一篇笔记\n\n嵌套目录中的文档。\n", "utf8");

const longName = "workspace-".repeat(9) + "end.md";
fs.writeFileSync(path.join(docsDir, longName), "# Long name");

const demoPath = path.join(docsDir, "demo.md");
const demoMarkdown = `---
title: 测试文档
---

# 测试文档

这是一段 **加粗**、*斜体* 和 \`行内代码\`，还有一个 FINDME 标记，以及 SINGLE_TOKEN 标记。

## 列表与任务

- 普通列表项
- [x] 已完成任务
- [ ] 未完成任务

## 表格

| 名称 | 数值 |
| --- | --- |
| Alpha | 1 |
| Beta | 2 |

## 代码

\`\`\`js
const answer = 42;
console.log(answer);
\`\`\`

## 数学

行内公式 $a^2 + b^2 = c^2$。

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

## 流程图

\`\`\`mermaid
graph TD
  A{"用户这次要做什么？<br/>取链基址 https://account.api.example.com/verification"} --> B["沿用账户 · 10011<br/>PUT /v1/accounts/{accountId}/verification"]
\`\`\`

## 图片

![示例图片](assets/sample.png)
`;
fs.writeFileSync(demoPath, demoMarkdown, "utf8");

const log = (...args) => console.log(...args);
const issues = [];

let electronApp = null;
try {
  const packagedExecutable = process.env.APPTYPORA_TEST_EXE;
  electronApp = await electron.launch({
    executablePath: packagedExecutable || path.join(root, "node_modules", "electron", "dist", "electron.exe"),
    args: packagedExecutable ? [] : ["."],
    cwd: root,
    env: {
      ...process.env,
      APPTYPORA_TEST: "1",
      APPTYPORA_USER_DATA: userDataDir,
      APPTYPORA_TEST_FOLDER: docsDir,
      APPTYPORA_TEST_FILE: demoPath,
    },
    timeout: 60000,
  });

  const page = await electronApp.firstWindow({ timeout: 30000 });
  page.on("console", (message) => {
    if (message.type() === "error") {
      const text = `console.error: ${message.text()}`;
      issues.push(text);
      log(text);
    }
  });
  page.on("pageerror", (error) => {
    const text = `pageerror: ${error.message}`;
    issues.push(text);
    log(text);
  });

  await page.waitForSelector("#editor .vditor-ir .vditor-reset", { timeout: 60000 });
  await page.waitForFunction(
    () => document.querySelector("#doc-title")?.textContent === "demo.md",
    null,
    { timeout: 30000 },
  );
  await page.waitForFunction(() => {
    const mermaids = Array.from(document.querySelectorAll("#editor .vditor-ir__preview .language-mermaid, #editor .vditor-ir__preview .mermaid"));
    return mermaids.length > 0 && mermaids.every((node) => node.getAttribute("data-processed") === "true" && node.querySelector("svg"));
  }, null, { timeout: 20000 });
  await page.waitForFunction(() => {
    const images = Array.from(document.querySelectorAll("#editor .vditor-ir img"));
    return images.length > 0 && images.every((image) => image.complete);
  }, null, { timeout: 20000 });
  await page.waitForFunction(
    () => document.querySelectorAll("#outline-list .outline-item").length >= 7,
    null,
    { timeout: 5000 },
  );

  await page.locator(".workspace-root > .tree-row").click();
  await page.waitForSelector('#file-tree .tree-label:text-is("demo.md")');
  const initial = await page.evaluate(() => ({
    title: document.querySelector("#doc-title")?.textContent,
    dirty: !document.querySelector("#dirty-dot")?.hidden,
    katex: document.querySelectorAll("#editor .katex").length,
    mermaid: document.querySelectorAll("#editor .vditor-ir__preview .language-mermaid svg, #editor .vditor-ir__preview .mermaid svg").length,
    tables: document.querySelectorAll("#editor table").length,
    taskInputs: document.querySelectorAll("#editor input[type=checkbox]").length,
    imageWidths: Array.from(document.querySelectorAll("#editor .vditor-ir img")).map((image) => image.naturalWidth),
    outline: Array.from(document.querySelectorAll("#outline-list .outline-item")).map((item) => item.textContent),
    tree: document.querySelector("#file-tree")?.innerText || "",
    workspace: document.querySelector("#editor.vditor")?.className,
  }));
  log(
    `initial render: KaTeX=${initial.katex}, Mermaid=${initial.mermaid}, tables=${initial.tables}, ` +
      `tasks=${initial.taskInputs}, outline=${initial.outline.length}, tree entries="${initial.tree.replace(/\n/g, ", ")}"`,
  );
  assert.equal(initial.title, "demo.md");
  assert.equal(initial.dirty, false);
  assert.ok(initial.katex > 0, "KaTeX should be rendered");
  const labels = await page.locator("#editor .vditor-ir__preview svg .node foreignObject").evaluateAll(nodes =>
    nodes.map(node => {
      const box = node.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(node.querySelector(".nodeLabel"));
      const text = range.getBoundingClientRect();
      return { label: node.textContent, fits: text.left >= box.left - 1 && text.right <= box.right + 1 &&
        text.top >= box.top - 1 && text.bottom <= box.bottom + 1 };
    }));
  assert.ok(labels.length >= 2 && labels.every(label => label.fits), JSON.stringify(labels));
  assert.ok(initial.mermaid > 0, "Mermaid SVG should be rendered");
  assert.ok(initial.tables >= 1, "table should be rendered");
  assert.ok(initial.taskInputs >= 2, "task list checkboxes should be rendered");
  assert.ok(initial.imageWidths.every((width) => width > 0), "relative image should load");
  assert.ok(initial.outline.includes("测试文档"), "outline should include the H1");
  assert.ok(initial.outline.includes("流程图"), "outline should include H2s");
  assert.ok(initial.tree.includes("demo.md"), "file tree should include demo.md");
  assert.ok(initial.tree.includes("notes"), "file tree should include folders");

  // Mode switching: IR -> source-only -> split preview -> IR.
  await page.click('#mode-switch button[data-mode="source"]');
  await page.waitForFunction(() => {
    const sv = document.querySelector("#editor .vditor-sv");
    const preview = document.querySelector("#editor .vditor-preview");
    return sv && getComputedStyle(sv).display !== "none" && preview && getComputedStyle(preview).display === "none";
  }, null, { timeout: 15000 });
  const sourceValue = await page.locator("#editor .vditor-sv").inputValue();
  assert.ok(sourceValue.includes("# 测试文档"), "source mode should show markdown");
  await page.click('#mode-switch button[data-mode="split"]');
  await page.waitForFunction(() => {
    const preview = document.querySelector("#editor .vditor-preview");
    return preview && getComputedStyle(preview).display !== "none" && preview.querySelector("h1");
  }, null, { timeout: 20000 });
  await page.click('#mode-switch button[data-mode="ir"]');
  await page.waitForFunction(() => {
    const ir = document.querySelector("#editor .vditor-ir");
    return ir && getComputedStyle(ir).display !== "none";
  }, null, { timeout: 15000 });
  log("mode switching: OK");

  // Find and replace all.
  await page.keyboard.press("Control+f");
  await page.waitForSelector("#findbar:not([hidden])", { timeout: 5000 });
  const searchBox = page.locator("#find-input");
  const beforeSearch = await page.evaluate(() => window.__appTest.getState().markdown);
  await searchBox.fill("S");
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => document.activeElement.id), "find-input");
  assert.equal(await page.locator("#find-count").innerText(), "0/0");
  await page.keyboard.type("INGLE_TOKEN", { delay: 160 });
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#find-count").innerText(), "1/1");
  assert.equal(await page.evaluate(() => CSS.highlights.get("main-find")?.size), 1);
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "find-input");
  assert.equal(await page.evaluate(() => window.__appTest.getState().markdown), beforeSearch);
  await searchBox.fill("FINDME");
  await searchBox.press("Enter");
  await page.waitForFunction(() => {
    const text = document.querySelector("#find-count")?.textContent || "";
    return /^1\/\d+$/.test(text) || (/^\d+\/\d+$/.test(text) && !text.startsWith("0/"));
  }, null, { timeout: 5000 }).catch(() => {});
  const findCountBefore = await page.locator("#find-count").textContent();
  assert.ok(/^1\/\d+$/.test(findCountBefore || ""), `find count expected 1/n, got ${findCountBefore}`);
  await page.click("#find-expand");
  await page.waitForSelector("#replace-row:not([hidden])");
  await page.locator("#replace-input").fill("REPLACED");
  await page.click("#replace-all");
  await page.waitForFunction(() => {
    const text = document.querySelector("#find-count")?.textContent || "";
    return text === "0/0" || text === "";
  }, null, { timeout: 5000 }).catch(() => {});
  const replacedState = await page.evaluate(() => ({
    markdown: window.__appTest.getState().markdown,
    dirty: window.__appTest.getState().dirty,
    replaceRowHidden: document.querySelector("#replace-row").hidden,
  }));
  assert.ok(replacedState.markdown.includes("REPLACED"), "replace-all should change the source");
  assert.ok(!replacedState.markdown.includes("FINDME"), "replace-all should remove old text");
  assert.equal(replacedState.dirty, true, "replacement should mark document dirty");

  // Replace the currently selected match (in-place editing path).
  await searchBox.fill("SINGLE_TOKEN");
  await searchBox.press("Enter");
  await page.waitForFunction(
    () => document.querySelector("#find-count")?.textContent === "1/1",
    null,
    { timeout: 5000 },
  );
  await page.locator("#replace-input").fill("SINGLE_DONE");
  await page.click("#replace-one");
  await page.waitForFunction(
    () => {
      const state = window.__appTest.getState();
      return state.markdown.includes("SINGLE_DONE") && !state.markdown.includes("SINGLE_TOKEN");
    },
    null,
    { timeout: 5000 },
  );
  await page.click("#find-close");
  await page.waitForSelector("#findbar", { state: "hidden" });
  log("find/replace: OK");

  // Edit in source mode and save with the application menu accelerator.
  await page.click('#mode-switch button[data-mode="source"]');
  await page.waitForFunction(() => {
    const sv = document.querySelector("#editor .vditor-sv");
    return sv && getComputedStyle(sv).display !== "none";
  }, null, { timeout: 10000 });
  await page.locator("#editor .vditor-sv").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\n保存测试 SAVE_CHECK");
  await page.waitForFunction(() => window.__appTest.getState().dirty === true, null, { timeout: 5000 });
  await page.keyboard.press("Control+s");
  await page.waitForFunction(() => window.__appTest.getState().dirty === false, null, { timeout: 15000 });
  const saved = fs.readFileSync(demoPath, "utf8");
  assert.ok(saved.includes("REPLACED"), "saved file should contain replaced text");
  assert.ok(saved.includes("SINGLE_DONE"), "saved file should contain in-place replacement text");
  assert.ok(saved.includes("保存测试 SAVE_CHECK"), "saved file should contain newly typed text");
  log("edit/save: OK");

  // Open a nested file through the file tree, then return to the main document.
  const zoom = () => electronApp.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.getZoomLevel());
  const initialZoom = await zoom();
  const originalWidth = await page.evaluate(() => innerWidth);
  for (const key of ["Control+=", "Control+Shift+=", "Control+NumpadAdd"]) {
    await page.keyboard.press(key);
    assert.ok(await zoom() > initialZoom, key);
    await page.waitForFunction(width => innerWidth < width, originalWidth);
    await page.keyboard.press(key.endsWith("Add") ? "Control+NumpadSubtract" : "Control+-");
    assert.ok(Math.abs(await zoom() - initialZoom) < 0.001);
    await page.waitForFunction(width => innerWidth === width, originalWidth);
  }
  const widthGrip = page.locator("#width-grip");
  const heightGrip = page.locator("#height-grip");
  const sidebarWidth = () => page.locator("#sidebar").evaluate(el => el.offsetWidth);
  async function drag(handle, dx, dy) {
    await handle.hover();
    const box = await handle.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
  }
  await drag(widthGrip, originalWidth * 0.55, 0);
  assert.ok(Math.abs(await sidebarWidth() - await page.evaluate(() => innerWidth * 0.45)) <= 1);
  await drag(widthGrip, -originalWidth * 0.4, 0);
  assert.equal(await sidebarWidth(), 180);
  await widthGrip.dblclick();
  assert.equal(await sidebarWidth(), 260);
  const initialTop = (await heightGrip.boundingBox()).y;
  await drag(heightGrip, 0, -60);
  assert.ok(Math.abs((await heightGrip.boundingBox()).y - initialTop + 60) < 2);
  await heightGrip.dblclick();
  assert.ok(Math.abs((await heightGrip.boundingBox()).y - initialTop) < 1);
  const visibleEnd = await page.getByText(longName, { exact: true }).first().evaluate(el => {
    const panel = document.querySelector("#tree-scroll");
    panel.scrollLeft = panel.scrollWidth;
    const recent = document.querySelector("#recent-list");
    const visible = recent.scrollWidth === recent.clientWidth &&
      document.querySelector("#files-panel").scrollLeft === 0 && panel.scrollLeft > 0 && el.scrollWidth <= el.clientWidth &&
      el.getBoundingClientRect().right <= panel.getBoundingClientRect().right;
    panel.scrollLeft = 0;
    return visible;
  });
  assert.ok(visibleEnd, "Horizontal scrolling should reveal the filename ending");

  await page.locator('#file-tree .tree-label:text-is("notes")').click();
  await page.waitForSelector('#file-tree .tree-label:text-is("other.md")', { state: "visible", timeout: 5000 });
  await page.locator('#file-tree .tree-label:text-is("other.md")').click();
  await page.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "other.md", null, {
    timeout: 10000,
  });
  await page.locator('#file-tree .tree-label:text-is("demo.md")').click();
  await page.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "demo.md", null, {
    timeout: 10000,
  });

  // Create a new Markdown file with the in-app prompt.
  await page.locator(".workspace-root > .tree-row").click({button:"right"});
  await page.locator("#context-menu button").filter({hasText:"新建 Markdown"}).click();
  await page.waitForSelector("#prompt-input", { timeout: 5000 });
  await page.locator("#prompt-input").fill("created-note.md");
  await page.click('#modal-root [data-action="confirm"]');
  await page.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "created-note.md", null, {
    timeout: 10000,
  });
  assert.ok(fs.existsSync(path.join(docsDir, "created-note.md")), "new file should be created on disk");
  await page.locator('#file-tree .tree-label:text-is("demo.md")').click();
  await page.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "demo.md", null, {
    timeout: 10000,
  });
  log("file tree/new file: OK");

  // Insert a local image through the toolbar (mock the native image picker).
  await electronApp.evaluate(({ dialog }, imagePath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [imagePath] });
  }, path.join(docsDir, "assets", "sample.png"));
  await page.locator('#editor .vditor-toolbar button[data-type="app-image"]').click();
  await page.waitForFunction(
    () => window.__appTest.getState().markdown.includes("assets/sample-1.png"),
    null,
    { timeout: 8000 },
  );
  assert.ok(fs.existsSync(path.join(docsDir, "assets", "sample-1.png")), "image should be copied into assets");
  await page.waitForFunction(() => window.__appTest.getState().dirty === true, null, { timeout: 5000 });
  await page.evaluate((file) => window.__appTest.openFile(file), demoPath);
  await page.waitForFunction(
    () => {
      const state = window.__appTest.getState();
      return state.dirty === false && !state.markdown.includes("assets/sample-1.png");
    },
    null,
    { timeout: 10000 },
  );

  // Insert a math block through the custom toolbar button.
  await page.locator('#editor .vditor-toolbar button[data-type="app-math"]').click();
  await page.waitForFunction(
    () => window.__appTest.getState().markdown.includes("E = mc^2"),
    null,
    { timeout: 8000 },
  );
  await page.evaluate((file) => window.__appTest.openFile(file), demoPath);
  await page.waitForFunction(() => window.__appTest.getState().dirty === false, null, { timeout: 10000 });
  log("image/math insertion: OK");

  // Theme, focus and typewriter toggles.
  await page.click('#mode-switch button[data-mode="ir"]');
  await page.waitForFunction(() => {
    const ir = document.querySelector("#editor .vditor-ir");
    return ir && getComputedStyle(ir).display !== "none";
  }, null, { timeout: 10000 });
  await page.click("#btn-theme");
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark", null, { timeout: 5000 });
  assert.ok(await page.locator("#editor.vditor").evaluate((element) => element.className.includes("vditor--dark")), "Vditor should switch to dark");
  await page.click("#btn-theme");
  await page.waitForFunction(() => document.documentElement.dataset.theme === "sepia", null, { timeout: 5000 });
  await page.click("#btn-theme");
  await page.waitForFunction(() => document.documentElement.dataset.theme === "light", null, { timeout: 5000 });
  await page.click("#btn-focus");
  await page.waitForFunction(() => document.body.classList.contains("focus-mode"));
  await page.click("#btn-typewriter");
  await page.waitForFunction(() => document.querySelector("#btn-typewriter")?.getAttribute("aria-pressed") === "true");
  assert.equal(await page.evaluate(() => window.__appTest.getState().settings.typewriterMode), true);
  await page.click("#btn-focus");
  await page.click("#btn-typewriter");
  log("theme/focus/typewriter: OK");

  // Settings: width control should update Vditor's content padding.
  await page.click("#btn-settings");
  await page.waitForSelector("#settings-modal:not([hidden])");
  const paddingBefore = await page
    .locator("#editor .vditor-ir .vditor-reset")
    .evaluate((element) => parseFloat(getComputedStyle(element).paddingLeft));
  await page.locator("#set-editor-width").evaluate((element) => {
    element.value = "600";
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(
    () => getComputedStyle(document.documentElement).getPropertyValue("--editor-width").trim() === "600px",
    null,
    { timeout: 5000 },
  );
  await page.waitForTimeout(250);
  const paddingAfter = await page
    .locator("#editor .vditor-ir .vditor-reset")
    .evaluate((element) => parseFloat(getComputedStyle(element).paddingLeft));
  assert.ok(paddingAfter > paddingBefore, `width setting should add side padding (${paddingBefore} -> ${paddingAfter})`);
  await page.locator("#set-editor-width").evaluate((element) => {
    element.value = "820";
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(
    () => getComputedStyle(document.documentElement).getPropertyValue("--editor-width").trim() === "820px",
    null,
    { timeout: 5000 },
  );
  await page.click("#settings-done");
  await page.waitForSelector("#settings-modal", { state: "hidden" });
  log("settings: OK");

  // Export HTML and PDF through the application's real export pipeline.
  const htmlPath = path.join(tmpRoot, "export.html");
  const pdfPath = path.join(tmpRoot, "export.pdf");
  const htmlResult = await page.evaluate(
    ([target]) => window.__appTest.exportDocument("html", target),
    [htmlPath],
  );
  assert.equal(htmlResult.canceled, false, "HTML export should not be cancelled");
  const exportedHtml = fs.readFileSync(htmlPath, "utf8");
  assert.ok(exportedHtml.includes("<!doctype html>"), "export should be a full HTML document");
  assert.ok(exportedHtml.includes("class=\"katex\""), "exported HTML should contain rendered math");
  assert.ok(/<svg[\s>]/.test(exportedHtml), "exported HTML should contain the rendered Mermaid SVG");
  assert.ok(exportedHtml.includes("data:image/png;base64,"), "relative images should be embedded");
  assert.ok(exportedHtml.includes("REPLACED"), "exported HTML should contain current content");
  assert.ok(!exportedHtml.includes("FINDME"), "exported HTML should not contain old content");
  const pdfResult = await page.evaluate(
    ([target]) => window.__appTest.exportDocument("pdf", target),
    [pdfPath],
  );
  assert.equal(pdfResult.canceled, false, "PDF export should not be cancelled");
  const pdfData = fs.readFileSync(pdfPath);
  assert.ok(pdfData.length > 10000, "PDF should be non-trivial");
  assert.equal(pdfData.subarray(0, 4).toString(), "%PDF", "PDF should start with the PDF magic bytes");
  log(`exports: OK (html ${exportedHtml.length} chars, pdf ${pdfData.length} bytes)`);

  await page.bringToFront();
  await drag(widthGrip, 40, 0);
  await page.waitForFunction(() => Number(localStorage.getItem('--sidebar-width')) === 300, null, {timeout:3000});
  await drag(heightGrip, 0, -45);
  const savedTop = (await heightGrip.boundingBox()).y;
  await page.reload();
  await page.waitForSelector("#file-tree .tree-row", { timeout: 5000 });
  assert.equal(await sidebarWidth(), 300);
  assert.ok(Math.abs((await heightGrip.boundingBox()).y - savedTop) < 2);
  const scrollLayout = await page.evaluate(() => {
    const tree = document.querySelector("#tree-scroll");
    const recent = document.querySelector("#recent-list");
    const header = document.querySelector(".folder-header");
    const title = document.querySelector(".section-title");
    const before = [header.offsetTop, title.offsetTop];
    for (let i = 0; i < 50; i++) {
      tree.firstElementChild.append(tree.querySelector(".tree-row").cloneNode(true));
      recent.append(recent.querySelector(".recent-item").cloneNode(true));
    }
    tree.scrollTop = 70;
    if (!tree.scrollTop || recent.scrollTop) return null;
    const treeAfter = tree.scrollTop;
    recent.scrollTop = 100;
    return {
      treeAfter,
      treeAfterRecent: tree.scrollTop,
      recentAfter: recent.scrollTop,
      headerBefore: before[0],
      headerAfter: header.offsetTop,
      titleBefore: before[1],
      titleAfter: title.offsetTop,
      recentScrollWidth: recent.scrollWidth,
      recentClientWidth: recent.clientWidth,
    };
  });
  // scrollTop is fractional on scaled displays; assert that scrolling is
  // independent and stays near the requested offset instead of using ===.
  assert.ok(scrollLayout, "tree and recent list should not share a scroll position");
  assert.ok(Math.abs(scrollLayout.treeAfter - 70) < 1, "tree scroll position");
  assert.ok(scrollLayout.recentAfter > 0, "recent list should scroll");
  assert.ok(Math.abs(scrollLayout.treeAfter - scrollLayout.treeAfterRecent) < 0.5,
    "scrolling recent list should not move the file tree");
  assert.equal(scrollLayout.headerBefore, scrollLayout.headerAfter);
  assert.equal(scrollLayout.titleBefore, scrollLayout.titleAfter);
  assert.equal(scrollLayout.recentScrollWidth, scrollLayout.recentClientWidth);
  log("sidebar layout and scrolling: OK");
  assert.equal(issues.length, 0, `Renderer issues: ${issues.join(" | ")}`);
  log("SMOKE TEST PASSED");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  if (electronApp) {
    try {
      await electronApp.close();
    } catch (error) {
      console.error("Failed to close Electron app:", error.message);
    }
  }
  if (!process.env.APPTYPORA_KEEP_TEST_DATA) {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  } else {
    console.log("Test data kept at", tmpRoot);
  }
}
