import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-modes-"));
const file = path.join(tmp, "modes.md");
const original = "# diagrams\n\n~~~mermaid\ngraph TD\nA-->B\n~~~\n\n~~~dot\ndigraph{A->B}\n~~~\n\n~~~flowchart\nst=>start: Start\ne=>end: End\nst->e\n~~~\n\nend\n";
fs.writeFileSync(file, original);
const exe = process.env.APPTYPORA_TEST_EXE;
const app = await electron.launch({
  executablePath: exe || path.resolve("node_modules/electron/dist/electron.exe"),
  args: exe ? [] : ["."],
  env: {...process.env, APPTYPORA_TEST:"1", APPTYPORA_USER_DATA:path.join(tmp,"profile"), APPTYPORA_TEST_FILE:file}
});
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(8000);
  const root = page.locator("#editor .vditor-ir .vditor-reset").first();
  const key = page.keyboard;
  const markdown = () => page.evaluate(() => window.__appTest.getState().markdown);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.waitForFunction(() => !!window.checkAppUpdates);
  const state = () => page.evaluate(() => window.__appTest.getState());
  const boxes = root.locator(".box");
  const first = boxes.first();
  const stamp = fs.statSync(file).mtimeMs;
  await page.waitForFunction(() => document.querySelectorAll(".vditor-ir [data-type=code-block]").length===3);
  await page.waitForFunction(() => [...document.querySelectorAll(".vditor-ir [data-type=code-block]")]
    .every(block => block.shadowRoot?.querySelector(".art")?.naturalWidth));
  assert.equal(await root.locator('.box[data-mode="即时"]').count(),3);
  const before=await markdown();
  await page.click("#btn-rightdock");
  await first.hover();
  await first.getByRole("button",{name:"分屏"}).click();
  assert.equal(await boxes.nth(1).getAttribute("data-mode"),"即时");
  await first.getByRole("button",{name:"即时"}).click();
  const grip=await first.locator(".grip").boundingBox();
  await page.mouse.move(grip.x+4,grip.y+4);
  await page.mouse.down();
  await page.mouse.move(grip.x+4,grip.y+84);
  await page.mouse.up();
  assert.ok((await first.locator(".grip").boundingBox()).y>grip.y+60);
  const image=first.locator(".art");
  await image.hover();
  await first.getByRole("button",{name:"原始尺寸"}).click();
  await image.hover();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0,-Math.log(1.8)/.002);
  await page.keyboard.up("Control");
  await page.waitForTimeout(120);
  assert.equal(await first.locator(".percent").textContent(),"180%");
  const transform=await image.evaluate(i=>i.style.transform);
  await image.dblclick();
  const dialog=page.locator("dialog.draw-modal");
  await dialog.waitFor();
  assert.ok(await dialog.evaluate(d=>d.clientWidth===innerWidth && d.clientHeight===innerHeight));
  await dialog.getByRole("button",{name:"原始尺寸"}).click();
  await dialog.locator(".art").hover();
  await key.down("Control");
  await page.mouse.wheel(0,-Math.log(5)/.002);
  await key.up("Control");
  await page.waitForFunction(()=>document.querySelector("dialog.draw-modal > div")
    .shadowRoot.querySelector(".percent").textContent==="500%");
  await dialog.locator(".art").click();
  assert.ok(await dialog.isVisible());
  await key.press("Escape");
  await dialog.waitFor({state:"detached"});
  assert.equal(await image.evaluate(i=>i.style.transform),transform);
  await image.dblclick();
  await page.mouse.move(3,3);
  await page.mouse.down();
  await page.mouse.move(70,3,{steps:5});
  await page.mouse.move(3,3,{steps:5});
  await page.mouse.up();
  assert.ok(await dialog.isVisible());
  await dialog.locator(".pane").click({position:{x:3,y:3}});
  await dialog.waitFor({state:"detached"});
  assert.equal(await markdown(),before);
  assert.equal((await state()).dirty,false);
  assert.equal(fs.statSync(file).mtimeMs,stamp);
  assert.equal(fs.readFileSync(file,"utf8"),original);
  await root.locator("p").last().click();
  await page.click('[data-type="app-mermaid"]');
  const source=root.locator('.box[data-mode="分屏"] textarea');
  assert.ok(await source.evaluate(i=>i.getRootNode().activeElement===i));
  await source.fill("graph TD\nStart-->Finish");
  await page.waitForFunction(()=>window.__appTest.getState().markdown.includes("Start-->Finish"));
  assert.equal(await boxes.count(),4);
  assert.equal(await source.count(),1);
  const created=root.locator('.box[data-mode="分屏"]');
  const afterInsert=await markdown();
  await created.locator(".head select + .delete-diagram").click();
  assert.equal(await boxes.count(),3);
  assert.equal(await markdown(),before);
  await key.press("Control+z");
  await page.waitForFunction(()=>window.__appTest.getState().markdown.includes("Start-->Finish"));
  assert.equal(await markdown(),afterInsert);
  await root.locator("p").last().click();
  await page.click('[data-type="app-mermaid"]');
  await root.locator(".head:has(.cancel) .delete-diagram").click();
  assert.equal(await markdown(),afterInsert);
  assert.deepEqual(errors,[]);
  console.log("PASS diagram editor and full-window viewer");
} finally {
  await app.close();
}
