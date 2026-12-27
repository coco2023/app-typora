import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-typora-project-"));
const profile = path.join(tmp, "profile");
const repo = path.join(tmp, "repo");
const repo2 = path.join(tmp, "repo2");
fs.mkdirSync(profile, { recursive: true });
for (const dir of ["src/main", "src/test", "docs", ".git", "node_modules/pkg"]) {
  fs.mkdirSync(path.join(repo, dir), { recursive: true });
}
fs.writeFileSync(path.join(repo, "root.java"), "class Root {}\n", "utf8");
fs.writeFileSync(path.join(repo, "src/main/App.java"), "public class App {\n  int value = 1;\n}\n", "utf8");
fs.writeFileSync(path.join(repo, "src/main/Other.java"), "public class Other {}\n", "utf8");
fs.writeFileSync(path.join(repo, "src/test/Test.java"), "public class Test {}\n", "utf8");
fs.writeFileSync(path.join(repo, "docs/readme.md"), "# 项目文档\n", "utf8");
fs.writeFileSync(path.join(repo, ".gitignore"), "node_modules/\n", "utf8");
fs.writeFileSync(path.join(repo, ".git/config"), "hidden", "utf8");
fs.writeFileSync(path.join(repo, "node_modules/pkg/index.js"), "hidden", "utf8");
fs.mkdirSync(repo2, { recursive: true });
fs.writeFileSync(path.join(repo2, "Second.java"), "public class Second {}\n", "utf8");
const starter = path.join(tmp, "starter.md");
fs.writeFileSync(starter, "# 主文档\n\n正文。\n", "utf8");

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
  page.setDefaultTimeout(15000);
  await page.waitForSelector("#editor .vditor-ir .vditor-reset");
  await page.waitForFunction(() => !!window.__appTest);

  const openProject = folder => page.evaluate((target) => {
    window.__appTest.rightDock.openProject(target);
  }, folder);
  const clickTree = target => page.evaluate((filePath) => {
    const node = Array.from(document.querySelectorAll(".rd-project-tree .rd-tree-node"))
      .find(item => item.dataset.path === filePath);
    node?.querySelector(":scope > .rd-tree-row")?.click();
  }, target);
  const nodeState = target => page.evaluate((filePath) => {
    const node = Array.from(document.querySelectorAll(".rd-project-tree .rd-tree-node"))
      .find(item => item.dataset.path === filePath);
    if (!node) return null;
    return {
      hidden: node.classList.contains("rd-filter-hidden"),
      expanded: node.classList.contains("expanded"),
      loaded: node.dataset.loaded === "true",
      children: Array.from(node.querySelectorAll(":scope > .rd-tree-children > .rd-tree-node"))
        .map(child => child.querySelector(":scope > .rd-tree-row .rd-tree-label")?.textContent || ""),
    };
  }, target);
  const rootLabels = () => page.evaluate(() => Array.from(
    document.querySelectorAll(".rd-project-tree > .rd-tree-node > .rd-tree-row .rd-tree-label")
  ).map(node => node.textContent));
  const waitChildren = target => page.waitForFunction((filePath) => {
    const node = Array.from(document.querySelectorAll(".rd-project-tree .rd-tree-node"))
      .find(item => item.dataset.path === filePath);
    return node && node.querySelectorAll(":scope > .rd-tree-children > .rd-tree-node").length > 0;
  }, target);

  await page.click("#btn-rightdock");
  await openProject(repo);
  await page.locator("#rightdock-panels .rd-panel:not([hidden]) .rd-project").waitFor();
  await page.waitForFunction(() => document.querySelectorAll(".rd-project-tree > .rd-tree-node").length > 0);
  assert.equal(await page.locator(".rd-tab.active .rd-tab-title").innerText(), "repo");
  const roots = await rootLabels();
  assert.ok(roots.includes("src"), "root folders should be listed");
  assert.ok(roots.includes(".gitignore"), "non-ignored dotfiles should be visible");
  assert.ok(!roots.includes(".git"), ".git should be hidden");
  assert.ok(!roots.includes("node_modules"), "node_modules should be hidden");
  assert.match(await page.locator(".rd-project-detail").innerText(), /从右侧选择文件/);

  await clickTree(path.join(repo, "src"));
  await waitChildren(path.join(repo, "src"));
  assert.deepEqual((await nodeState(path.join(repo, "src"))).children.sort(), ["main", "test"]);
  await clickTree(path.join(repo, "src/main"));
  await waitChildren(path.join(repo, "src/main"));
  assert.deepEqual((await nodeState(path.join(repo, "src/main"))).children.sort(), ["App.java", "Other.java"]);

  // Clicking a file updates the left detail in the same project tab.
  await clickTree(path.join(repo, "src/main/App.java"));
  await page.locator(".rd-project-detail .rd-code-view").waitFor();
  assert.match(await page.locator(".rd-project-detail .rd-code-view").innerText(), /public class App/);
  assert.equal(await page.locator(".rd-tab").count(), 1, "project tree file click must not create a new tab");
  await page.locator(".rd-project-detail .rd-code-pre").click();
  await page.keyboard.press("Control+f");
  await page.waitForFunction(() => document.querySelector("#find-scope")?.textContent === "右侧阅读区");
  await page.locator("#find-input").fill("public class App");
  await page.waitForFunction(() => document.querySelector("#find-count").textContent === "1/1");
  await clickTree(path.join(repo, "src/main/Other.java"));
  assert.equal(await page.locator("#findbar").isHidden(), true);
  await page.waitForFunction(() => {
    const view = document.querySelector(".rd-project-detail .rd-code-view");
    return view && view.innerText.includes("public class Other");
  });
  assert.equal(await page.locator(".rd-tab").count(), 1);

  // Load another branch, then filter loaded nodes.
  await clickTree(path.join(repo, "src/test"));
  await waitChildren(path.join(repo, "src/test"));
  await page.fill(".rd-tree-filter", "Other");
  await page.waitForFunction(() => {
    const node = Array.from(document.querySelectorAll(".rd-project-tree .rd-tree-node"))
      .find(item => item.dataset.path.endsWith("Other.java"));
    return node && !node.classList.contains("rd-filter-hidden");
  });
  assert.equal((await nodeState(path.join(repo, "src/main/App.java"))).hidden, true);
  assert.ok(await page.locator(".rd-tree-node.active .rd-tree-label", { hasText: "Other.java" }).count());
  await page.fill(".rd-tree-filter", "no-such-file");
  await page.locator(".rd-tree-scroll > .rd-tree-empty").waitFor();
  assert.match(await page.locator(".rd-tree-scroll > .rd-tree-empty").innerText(), /没有匹配的文件/);
  await page.fill(".rd-tree-filter", "");
  assert.equal((await nodeState(path.join(repo, "src/main/App.java"))).hidden, false);

  // Refresh reloads the root and clears expansion.
  await page.locator('.rd-tree-btn[title="刷新项目树"]').click();
  await page.waitForFunction(() => !document.querySelector(".rd-project-tree .rd-tree-node[data-dir='true']")?.classList.contains("expanded"));
  const refreshedRoots = await rootLabels();
  assert.ok(!refreshedRoots.includes(".git"));
  assert.ok(!refreshedRoots.includes("node_modules"));

  // A second project replaces the existing project tab, keeping only one project tree.
  await openProject(repo2);
  await page.waitForFunction(() => document.querySelector(".rd-tab.active .rd-tab-title")?.textContent === "repo2");
  await page.waitForFunction(() => document.querySelector(".rd-project-tree > .rd-tree-node .rd-tree-label")?.textContent === "Second.java");
  assert.equal(await page.locator(".rd-tab").count(), 1, "one window should keep one project tree tab");

  // A separate single-file tab remains independent of the project tree.
  await page.evaluate((filePath) => window.__appTest.rightDock.openFile(filePath), path.join(repo2, "Second.java"));
  await page.waitForFunction(() => document.querySelector(".rd-tab.active .rd-tab-title")?.textContent === "Second.java");
  assert.equal(await page.locator(".rd-tab").count(), 2);
  assert.equal(await page.locator("#rightdock-panels .rd-panel:not([hidden]) .rd-project").count(), 0);
  await page.locator("#rightdock-panels .rd-panel:not([hidden]) .rd-code-view").waitFor();
  assert.match(await page.locator("#rightdock-panels .rd-panel:not([hidden]) .rd-code-view").innerText(), /public class Second/);

  const state = await page.evaluate(() => window.__appTest.getState());
  assert.equal(state.currentFilePath, starter);
  assert.equal(state.dirty, false);
  assert.deepEqual(errors, []);
  console.log("RIGHT DOCK PROJECT TESTS PASSED");
} finally {
  if (app) await app.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
