import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-txt-"));
const txt = path.join(tmp, "example.TXT");
const other = path.join(tmp, "other.txt");
const md = path.join(tmp, "sample.md");
const raw = "# 业务总览\n\n**重点**\n\n末行  ";
const bytes = value => "\ufeff" + value.replaceAll("\n", "\r\n");
const exe = process.env.APPTYPORA_TEST_EXE;
const errors = [];
let app, page;
const state = () => page.evaluate(() => window.__appTest.getState());
const open = async file => assert.ok(await page.evaluate(p => window.__appTest.openFile(p), file));
const mode = async name => {
  await page.click('#mode-switch [data-mode="' + name + '"]');
  await page.waitForSelector('#mode-switch .active[data-mode="' + name + '"]');
};
async function start() {
  app = await electron.launch({
    executablePath: exe || path.resolve("node_modules/electron/dist/electron.exe"),
    args: exe ? [] : ["."],
    env: { ...process.env, APPTYPORA_TEST:"1", APPTYPORA_USER_DATA:path.join(tmp,"profile"),
      APPTYPORA_TEST_FILE:txt },
  });
  page = await app.firstWindow();
  page.setDefaultTimeout(7000);
  page.on("pageerror", e => errors.push(e.stack || e.message));
  await page.waitForFunction(() => document.querySelector("#doc-title").textContent === "example.TXT");
}
try {
  fs.writeFileSync(txt, bytes(raw));
  fs.writeFileSync(other, "# Other");
  fs.writeFileSync(md, "# Markdown");
  await start();
  await page.waitForSelector("#editor .vditor-ir h1");
  assert.equal((await state()).mode,"ir");
  await mode("source");
  await mode("split");
  await page.waitForSelector("#editor .vditor-preview h1");
  await mode("ir");
  const buttons = page.locator("#mode-switch button");
  assert.deepEqual(await buttons.allTextContents(), ["即时", "源码", "分屏"]);
  assert.equal((await state()).markdown, raw);
  assert.equal((await state()).dirty, false);
  assert.equal(fs.readFileSync(txt,"utf8"), bytes(raw));

  await mode("source");
  await page.fill("#editor .vditor-sv","# 新标题\n\n源码中的编辑");
  await mode("split");
  await mode("ir");
  assert.match((await state()).markdown,/源码中的编辑/);
  await page.locator("#editor .vditor-ir").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("即时模式修改");
  await mode("source");
  assert.match(await page.inputValue("#editor .vditor-sv"),/即时模式修改/);
  assert.equal((await state()).dirty,true);
  assert.equal(fs.readFileSync(txt,"utf8"),bytes(raw));
  const changed = (await state()).markdown;
  assert.ok(await page.evaluate(() => window.__appTest.save()));
  assert.equal(fs.readFileSync(txt,"utf8"),bytes(changed));
  assert.equal((await state()).currentFilePath,txt);
  assert.equal((await state()).dirty,false);

  await mode("split");
  await open(other);
  assert.equal((await state()).mode,"ir");
  await open(md);
  assert.deepEqual(await buttons.allTextContents(), ["即时", "源码", "分屏"]);
  const key = "txt-mode:" + other.toLowerCase();
  await page.evaluate(k => localStorage.setItem(k,"plain"), key);
  await app.close();
  await start();
  assert.equal((await state()).mode,"split");
  await open(other);
  assert.equal((await state()).mode,"source");
  assert.equal(await page.evaluate(k => localStorage.getItem(k), key),"source");
  assert.ok(await page.locator("#plain-text").isHidden());
  await page.keyboard.press("Control+Alt+1");
  await page.waitForSelector("#editor .vditor-ir h1");
  assert.equal((await state()).markdown, "# Other");
  assert.equal((await state()).dirty,false);
  // Vditor may use this key for heading level 4. It must not open the plain editor.
  await page.keyboard.press("Control+Alt+4");
  assert.equal((await state()).mode,"ir");
  assert.ok(await page.locator("#plain-text").isHidden());
  assert.deepEqual(errors,[]);
  assert.equal(fs.readFileSync(other, "utf8"), "# Other");
  await open(other);
  console.log("TXT MODES PASSED");
} finally {
  if (app) await app.close();
  fs.rmSync(tmp, {recursive:true, force:true});
}
