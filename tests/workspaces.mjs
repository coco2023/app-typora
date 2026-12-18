import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-roots-"));
const a = path.join(tmp, "Learning");
const b = path.join(tmp, "Notes");
const profile = path.join(tmp, "profile");
const target = path.join(a, "channels", "nested", "detail.txt");
const config = path.join(profile, "state.json");
const exe = process.env.APPTYPORA_TEST_EXE;
let app, page;
const errors = [];
const label = name => page.locator('#file-tree .tree-label:text-is("' + name + '")');
const roots = () => page.locator(".workspace-root > .tree-row");
const menu = () => page.locator("#context-menu");
const right = async name => {
  await label(name).click({button:"right"});
  await menu().waitFor();
};
const choose = text => menu().getByText(text, {exact:true}).click();
async function start() {
  app = await electron.launch({
    executablePath: exe || path.resolve("node_modules/electron/dist/electron.exe"),
    args: exe ? [] : ["."],
    env: { ...process.env, APPTYPORA_TEST:"1", APPTYPORA_USER_DATA:profile, APPTYPORA_TEST_FILE:target },
  });
  page = await app.firstWindow();
  page.setDefaultTimeout(12000);
  page.on("pageerror", e => errors.push(e.message));
  await page.waitForFunction(() => document.querySelector("#doc-title").textContent === "detail.txt");
  assert.equal(await page.locator(".tree-node.expanded").count(), 0);
  assert.equal(await page.locator(".tree-children .tree-node").count(), 0);
}
try {
  for (const dir of [profile, b, path.dirname(target)]) fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(config, JSON.stringify({lastFolder:a}));
  fs.writeFileSync(target, "content");
  for (let i=0;i<30;i++) fs.writeFileSync(path.join(a,i+".md"), "# test");
  fs.writeFileSync(path.join(b,"sample.txt"),"notes");
  await start();
  assert.deepEqual(await roots().allTextContents(), ["Learning"]);
  await page.evaluate(async dir => {
    await window.__appTest.openFolder(dir);
    await window.__appTest.openFolder(dir);
  }, b);
  assert.equal(await roots().count(),2);
  await right("Learning");
  assert.doesNotMatch(await menu().innerText(), /回收站|重命名/);
  await choose("设置工作区别名");
  await page.fill("#prompt-input","业务学习");
  await page.press("#prompt-input","Enter");
  await label("业务学习").waitFor();
  const from = await roots().nth(1).boundingBox();
  const to = await roots().first().boundingBox();
  await page.mouse.move(from.x + 60, from.y + 14);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + 6, {steps: 12});
  await page.mouse.move(to.x + 60, to.y + 5);
  await page.waitForSelector(".workspace-root.drop-before");
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector(".workspace-root .tree-label").textContent === "Notes");
  assert.deepEqual(await roots().allTextContents(),["Notes","业务学习"]);
  console.log("Migration, duplicate, alias and order: OK");
  await label("Notes").click();
  await label("sample.txt").waitFor();
  await page.click("#btn-locate");
  await page.locator(".active > .tree-row .tree-label:text-is('detail.txt')").waitFor();
  assert.equal(await page.locator(".tree-node[data-depth='1'][data-dir='false']").count(),31);
  for (const item of ["channels","detail.txt"]) {
    await right(item);
    assert.doesNotMatch(await menu().innerText(), /从工作区移除|工作区别名/);
    assert.match(await menu().innerText(), /移到回收站/);
    await page.keyboard.press("Escape");
  }
  await label("业务学习").click();
  assert.ok(await label("sample.txt").isVisible());
  await label("业务学习").click();
  await label("detail.txt").waitFor();
  fs.writeFileSync(path.join(b,"new.txt"),"added");
  await right("Notes");
  await choose("刷新工作区");
  await label("new.txt").waitFor();
  await right("业务学习");
  await choose("折叠所有子目录");
  await label("channels").waitFor();
  assert.equal(await label("detail.txt").count(),0);
  await page.click("#btn-collapse");
  assert.equal(await page.locator(".expanded").count(),0);
  await label("业务学习").click();
  await label("channels").waitFor();
  assert.equal(await label("nested").count(),0);
  console.log("Independent expansion, full listing, refresh, locate and collapse: OK");
  await app.close();
  await start();
  assert.deepEqual(await roots().allTextContents(),["Notes","业务学习"]);
  await right("业务学习");
  await choose("从工作区移除");
  assert.equal(await roots().count(),1);
  assert.ok(await page.isDisabled("#btn-locate"));
  assert.equal(await page.evaluate(() => window.__appTest.getState().markdown),"content");
  assert.equal(fs.readFileSync(target,"utf8"),"content");
  assert.ok(await page.locator(".recent-name:text-is('detail.txt')").count());
  await right("Notes");
  await choose("从工作区移除");
  await page.locator("#empty-folder").waitFor();
  await app.close();
  await start();
  assert.equal(await roots().count(),0);
  assert.deepEqual(errors,[]);
  console.log("WORKSPACE TESTS PASSED");
} finally {
  if (app) await app.close();
  fs.rmSync(tmp,{ recursive:true, force:true });
}
