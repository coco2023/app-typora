import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-typora-web-"));
const profile = path.join(tmp, "profile");
const starter = path.join(tmp, "starter.md");
fs.mkdirSync(profile, { recursive: true });
fs.writeFileSync(starter, "# 主文档\n\n正文。\n", "utf8");

const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, "http://127.0.0.1").pathname;
  if (pathname === "/") {
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Set-Cookie": "rdtest=one; Path=/; Max-Age=86400",
    });
    response.end('<!doctype html><meta charset="utf-8"><title>Home Page</title><h1 id="home">Home Page</h1><a id="popup" href="/second" target="_blank">Open second</a><script>document.cookie="clientCookie=yes; path=/";</script>');
    return;
  }
  if (pathname === "/second") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end("<!doctype html><meta charset=\"utf-8\"><title>Second Page</title><h1>Second Page</h1>");
    return;
  }
  if (pathname === "/linked") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end("<!doctype html><meta charset=\"utf-8\"><title>Linked Page</title><h1>Linked Page</h1>");
    return;
  }
  if (pathname === "/slow") {
    setTimeout(() => {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end("<!doctype html><meta charset=\"utf-8\"><title>Slow Page</title><h1>Slow Page</h1>");
    }, 1200);
    return;
  }
  response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  response.end("not found");
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}/`;
const linker = path.join(tmp, "linker.md");
fs.writeFileSync(linker, `# 链接\n\n[网页](${base}linked)\n`, "utf8");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const packagedExe = process.env.APPTYPORA_TEST_EXE;
const launch = () => electron.launch({
  executablePath: packagedExe || path.resolve("node_modules/electron/dist/electron.exe"),
  args: packagedExe ? [] : ["."],
  env: {
    ...process.env,
    APPTYPORA_TEST: "1",
    APPTYPORA_USER_DATA: profile,
    APPTYPORA_TEST_FILE: starter,
  },
});

let app;
let restarted;
try {
  app = await launch();
  let page = await app.firstWindow();
  let errors = [];
  page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
  page.setDefaultTimeout(15000);
  await page.waitForSelector("#editor .vditor-ir .vditor-reset");
  await page.waitForFunction(() => !!window.__appTest);

  const browserList = () => app.evaluate(() => globalThis.__appTyporaTest.listRightBrowsers());
  const cookiesAt = url => app.evaluate((_electron, target) => globalThis.__appTyporaTest.rightBrowserCookies(target), url);
  const waitBrowser = async (predicate, timeout = 12000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const list = await browserList();
      if (predicate(list)) return list;
      await sleep(100);
    }
    throw new Error("等待网页视图状态超时: " + JSON.stringify(await browserList()));
  };
  const normalize = value => page.evaluate((input) => window.__appTest.rightDock.normalizeAddress(input), value);
  const activeTitle = () => page.locator(".rd-tab.active .rd-tab-title").innerText();

  assert.equal(await page.locator("#rightdock").isHidden(), true);
  await page.click("#btn-rightdock");
  await page.locator("#rightdock-start").waitFor();
  assert.equal(await page.locator('#rightdock-start [data-rd-action="browser"]').isEnabled(), true);

  assert.equal(await normalize(`127.0.0.1:${port}`), `http://127.0.0.1:${port}`);
  assert.equal(await normalize("localhost:3000"), "http://localhost:3000");
  assert.equal(await normalize("hello world"), "https://www.google.com/search?q=hello%20world");

  // Browser card opens a blank web tab with the Start navigation page inside it.
  await page.locator('#rightdock-start [data-rd-action="browser"]').click();
  await page.locator(".rd-web").waitFor();
  assert.equal(await activeTitle(), "新标签页");
  const embeddedStart = page.locator(".rd-web-surface .rightdock-start");
  await embeddedStart.waitFor();
  assert.equal(await embeddedStart.isVisible(), true, "blank web tab should show Start navigation");
  assert.equal(await embeddedStart.locator("[data-rd-action]").count(), 3);
  await waitBrowser(list => list.length === 1 && list[0].attached === false);
  assert.equal(await page.locator(".rd-web-surface .rightdock-start").isVisible(), true);

  // Typing a URL must not be cleared while the page is still loading.
  const slowUrl = `http://127.0.0.1:${port}/slow`;
  await page.locator(".rd-web-address").fill(`127.0.0.1:${port}/slow`);
  await page.locator(".rd-web-address").press("Enter");
  await page.waitForTimeout(200);
  assert.equal(await page.locator(".rd-web-address").inputValue(), slowUrl, "address bar should keep the typed URL while loading");
  await waitBrowser(list => list.length === 1 && list[0].url === slowUrl && list[0].title === "Slow Page", 15000);
  await page.waitForFunction(() => document.querySelector(".rd-tab.active .rd-tab-title")?.textContent === "Slow Page");
  assert.equal(await embeddedStart.isHidden(), true, "Start should hide once navigation begins");

  await page.locator(".rd-web-address").fill(`127.0.0.1:${port}`);
  await page.locator(".rd-web-address").press("Enter");
  await waitBrowser(list => list.length === 1 && list[0].url === base && list[0].title === "Home Page");
  await page.waitForFunction(() => document.querySelector(".rd-tab.active .rd-tab-title")?.textContent === "Home Page");
  await page.waitForFunction((url) => document.querySelector(".rd-web-address")?.value === url, base);
  let list = await browserList();
  assert.equal(list[0].attached, true);
  assert.ok(list[0].bounds && list[0].bounds.width > 100 && list[0].bounds.height > 100, "native view should cover the web surface");

  await app.evaluate(({webContents}, url) => {
    const web = webContents.getAllWebContents().find(w => w.getURL() === url);
    web.focus();
    web.sendInputEvent({type:"mouseMove", x:20, y:20});
    web.sendInputEvent({type:"keyDown", keyCode:"F", modifiers:["control"]});
    web.sendInputEvent({type:"keyUp", keyCode:"F", modifiers:["control"]});
  }, base);
  await page.waitForFunction(() => document.activeElement.id === "find-input");
  assert.equal(await page.locator("#find-scope").innerText(), "右侧阅读区");
  await page.locator("#find-input").fill("Home Page");
  await page.waitForFunction(() => document.querySelector("#find-count").textContent === "1/1");
  await page.locator("#find-input").press("Escape");

  // One click opens Start directly and preserves the original web view.
  const originalId = list[0].tabId;
  await page.click("#rightdock-add");
  assert.equal(await page.locator("#context-menu").isVisible(), false);
  assert.equal(await page.locator(".rd-tab").count(), 2);
  assert.equal(await page.locator(".rd-tab.active .rd-tab-title").innerText(), "新标签页");
  assert.equal(await embeddedStart.locator("[data-rd-action]:visible").count(), 3);
  await page.locator(".rd-tab.active .rd-tab-title").click({ button: "middle" });
  await waitBrowser(items => items.length === 1 && items[0].tabId === originalId && items[0].attached && items[0].url === base);

  // Address navigation, back and forward.
  await page.locator(".rd-web-address").fill(`127.0.0.1:${port}/second`);
  await page.locator(".rd-web-address").press("Enter");
  await waitBrowser(list => list[0].url === base + "second" && list[0].title === "Second Page");
  await page.locator('.rd-web-btn[title="后退"]').click();
  await waitBrowser(list => list[0].url === base && list[0].title === "Home Page");
  await page.locator('.rd-web-btn[title="前进"]').click();
  await waitBrowser(list => list[0].url === base + "second" && list[0].title === "Second Page");

  // Return home and verify target=_blank opens another right-side tab.
  await page.locator(".rd-web-address").fill(`127.0.0.1:${port}`);
  await page.locator(".rd-web-address").press("Enter");
  await waitBrowser(list => list.length === 1 && list[0].url === base);
  const homeTab = (await browserList())[0];
  await app.evaluate(async (_electron, tabId) => {
    await globalThis.__appTyporaTest.executeRightBrowser(tabId, 'document.querySelector("#popup").click()');
    return true;
  }, homeTab.tabId);
  await waitBrowser(list => list.length === 2 && list.some(item => item.title === "Second Page"));
  await page.waitForFunction(() => document.querySelector(".rd-tab.active .rd-tab-title")?.textContent === "Second Page");
  assert.equal(await page.locator(".rd-tab").count(), 2);

  // Server and page cookies are kept in the dedicated persistent session.
  const sessionCookies = await cookiesAt(base);
  assert.ok(sessionCookies.some(cookie => cookie.name === "rdtest" && cookie.value === "one"));
  assert.ok(sessionCookies.some(cookie => cookie.name === "clientCookie" && cookie.value === "yes"));

  // Switching to a local file tab detaches the native web view; switching back restores it.
  await page.evaluate((filePath) => window.__appTest.rightDock.openFile(filePath), starter);
  await page.waitForFunction(() => document.querySelector(".rd-tab.active .rd-tab-title")?.textContent === "starter.md");
  await waitBrowser(list => list.length === 2 && list.every(item => item.attached === false));
  await page.locator(".rd-tab-title", { hasText: "Home Page" }).first().click();
  await page.waitForFunction(() => document.querySelector(".rd-tab.active .rd-tab-title")?.textContent === "Home Page");
  await waitBrowser(list => list.some(item => item.title === "Home Page" && item.attached === true));

  const state = await page.evaluate(() => window.__appTest.getState());
  assert.equal(state.currentFilePath, starter);
  assert.equal(state.dirty, false);

  // Unsaved changes must cover the native web surface. Cancel restores the same page.
  await page.locator("#editor .vditor-ir .vditor-reset").first().click();
  await page.keyboard.type("unsaved");
  await page.waitForFunction(() => window.__appTest.getState().dirty);
  await page.evaluate(() => { void window.__appTest.newDocument(); });
  await page.locator("#modal-root .dialog-modal").waitFor();
  try {
    await waitBrowser(list => list.every(item => !item.attached), 2000);
  } finally {
    await page.locator('#modal-root [data-value="cancel"]').click();
    assert.equal(await page.evaluate(() => window.__appTest.getState().dirty), true);
    await page.evaluate(() => window.__appTest.save());
  }
  await waitBrowser(list => list.some(item => item.title === "Home Page" && item.attached));

  // A main-document http(s) link routes directly to a web tab.
  await page.evaluate((filePath) => window.__appTest.openFile(filePath), linker);
  await page.waitForFunction(() => window.__appTest.getState().currentFilePath.endsWith("linker.md"));
  const mainLink = page.locator('#editor .vditor-ir__node[data-type="a"]', { hasText: "网页" }).first();
  await mainLink.waitFor();
  await mainLink.click({ modifiers: ["Control"] });
  await waitBrowser(list => list.some(item => item.url === base + "linked" && item.title === "Linked Page"));
  await page.waitForFunction(() => document.querySelector(".rd-tab.active .rd-tab-title")?.textContent === "Linked Page");

  assert.deepEqual(errors, []);

  // Restarting keeps cookies, drops tabs, and leaves the dock hidden by default.
  await sleep(500);
  await app.close();
  app = null;
  restarted = await launch();
  page = await restarted.firstWindow();
  await page.waitForSelector("#editor .vditor-ir .vditor-reset");
  await page.waitForFunction(() => !!window.__appTest);
  assert.equal(await page.locator("#rightdock").isHidden(), true);
  assert.equal(await page.locator(".rd-tab").count(), 0);
  const persisted = await restarted.evaluate(
    (_electron, target) => globalThis.__appTyporaTest.rightBrowserCookies(target),
    base
  );
  assert.ok(persisted.some(cookie => cookie.name === "rdtest" && cookie.value === "one"), "cookies should persist across restart");
  console.log("RIGHT DOCK WEB TESTS PASSED");
} finally {
  try { if (app) await app.close(); } catch {}
  try { if (restarted) await restarted.close(); } catch {}
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(tmp, { recursive: true, force: true });
}
