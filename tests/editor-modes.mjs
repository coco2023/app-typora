import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-modes-"));
const file = path.join(tmp, "modes.md");
const original = "# 标题\n\n**Bold** and [link](#标题)\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n```js\nconst a = 1;\n```\n\n" + "正文段落\n\n".repeat(45) + "Hello Anchor42 end\n\n" + "之后的内容\n\n".repeat(45) + "Tail\n";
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
  const source = page.locator("#editor textarea.vditor-sv");
  const preview = page.locator("#editor .vditor-preview");
  const modes = ["ir", "source", "split"];
  const state = () => page.evaluate(() => window.__appTest.getState());
  async function mode(name, shortcut = false) {
    if (shortcut) await key.press("Control+Alt+" + (modes.indexOf(name) + 1));
    else await page.click('#mode-switch [data-mode="' + name + '"]');
    await page.waitForSelector('#mode-switch .active[data-mode="' + name + '"]');
    assert.equal(await root.isVisible(), name === "ir");
    assert.equal(await source.isVisible(), name !== "ir");
    assert.equal(await preview.isVisible(), name === "split");
  }
  async function reset(name, text = original) {
    await mode("ir");
    fs.writeFileSync(file, text);
    await page.evaluate(f => window.__appTest.openFile(f), file);
    if (name !== "ir") await mode(name);
  }
  async function place(name, select = false) {
    const target = name === "ir" ? root.locator("p").filter({hasText:"Anchor42"}).first() : source;
    await target.scrollIntoViewIfNeeded();
    await target.evaluate((el, select) => {
      el.focus();
      if (el.tagName === "TEXTAREA") {
        const i = el.value.indexOf("Anchor42");
        el.setSelectionRange(i, i + (select ? 8 : 0));
        el.scrollTop = el.scrollHeight / 2 - el.clientHeight / 2;
      } else {
        const node = el.firstChild;
        const i = node.data.indexOf("Anchor42");
        getSelection().setBaseAndExtent(node,i,node,i + (select ? 8 : 0));
      }
    }, select);
  }
  async function check(label, fn) {
    try { await fn(); console.log("PASS",label); }
    catch (e) { errors.push(label + " " + e.message.slice(0,180)); console.error(errors.at(-1)); }
  }
  for (const from of modes) for (const to of modes) {
    if (from === to) continue;
    await check(from+" -> "+to, async () => {
      await reset(from);
      const before = await markdown();
      const select = modes.indexOf(from) > modes.indexOf(to);
      await place(from, select);
      await mode(to);
      assert.ok((await markdown()) === before, "transition changed Markdown");
      assert.equal((await state()).dirty, false);
      const scroll = await (to === "ir" ? root : source).evaluate(el => el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight));
      assert.ok(scroll > 0.2 && scroll < 0.8, "scroll ratio "+scroll);
      const focus = await page.evaluate(() => document.activeElement.tagName);
      assert.equal(focus, to === "ir" ? "PRE" : "TEXTAREA", "focus");
      await key.type("EDIT");
      const result = await markdown();
      assert.ok(result === before.replace("Anchor42",select ? "EDIT" : "EDITAnchor42"),
        "wrong edit location: "+ result.indexOf("EDIT")+" expected "+before.indexOf("Anchor42"));
    });
  }
  for (const name of modes) {
    await check(name+" edit/undo/redo/save",async () => {
      await reset(name, "# Sample\n\nHello Anchor42 end\n");
      await place(name);
      await page.waitForTimeout(950);
      await key.type("abc");
      await page.waitForTimeout(950);
      assert.ok((await markdown()).includes("abcAnchor42"));
      await key.press("Control+z");
      await page.waitForTimeout(220);
      assert.ok((await markdown()).includes("Hello Anchor42 end"),"undo");
      await page.waitForFunction(() => !window.__appTest.getState().dirty, null, { timeout: 2500 });
      await key.press("Control+y");
      await page.waitForTimeout(220);
      assert.ok((await markdown()).includes("abcAnchor42"),"redo");
      if (name === "split") await preview.getByText("Hello abcAnchor42 end").waitFor();
      assert.equal((await state()).dirty, true, "redo must mark document dirty");
      await key.press("Control+s");
      await page.waitForFunction(() => !window.__appTest.getState().dirty);
      assert.match(fs.readFileSync(file,"utf8"),/Hello abcAnchor42 end/);
      await page.evaluate(f => window.__appTest.openFile(f), file);
      assert.ok((await markdown()).includes("abcAnchor42"));
    });
    await check(name+" find/replace",async () => {
      await reset(name, "# Sample\n\nHello Anchor42 and Anchor42\n");
      await (name === "ir" ? root : source).click();
      await key.press("Control+h");
      await page.fill("#find-input","Anchor42");
      await page.press("#find-input","Enter");
      assert.equal(await page.innerText("#find-count"), "1/2");
      await page.press("#find-input","Enter");
      assert.equal(await page.innerText("#find-count"), "2/2");
      await page.fill("#replace-input","Done");
      await page.click("#replace-one");
      await page.waitForTimeout(300);
      assert.ok((await markdown()).includes("Hello Anchor42 and Done"),"replace one");
      await page.click("#find-close");
    });
  }
  await check("backward selection across paragraph boundaries", async () => {
    await reset("ir", "One\n\nTwo\n\nThree\n");
    await root.evaluate(el => {
      el.focus();
      const p = el.querySelectorAll("p");
      getSelection().setBaseAndExtent(p[1], p[1].childNodes.length, p[0], 0);
    });
    await mode("source");
    assert.deepEqual(await source.evaluate(el => [el.value.slice(el.selectionStart,el.selectionEnd), el.selectionDirection]), ["One\n\nTwo","backward"]);
  });
  await check("heading start and Unicode selection", async () => {
    await reset("split", "# 测试🎯\n\nBody\n");
    await source.evaluate(el => el.setSelectionRange(2,6,"backward"));
    await mode("ir");
    assert.equal(await page.evaluate(() => getSelection().toString()),"测试🎯");
    await key.insertText("改名");
    assert.equal((await markdown()).trim(),"# 改名\n\nBody");
  });
  await check("dirty round trip, repeated Chinese text and save", async () => {
    await reset("ir", "# 同名\n\n词条一\n\n词条一\n\n尾部\n");
    const second = root.locator("p").nth(1);
    await second.click();
    await key.press("End");
    await key.insertText("新增");
    for (const name of ["source","split","ir","split","source","ir"]) {
      await mode(name);
      assert.equal((await markdown()).trim(), "# 同名\n\n词条一\n\n词条一新增\n\n尾部");
      assert.equal((await state()).dirty, true);
    }
    await key.type("!");
    assert.match(await markdown(),/词条一新增!/);
    await page.evaluate(() => window.__appTest.save());
    await page.evaluate(f => window.__appTest.openFile(f), file);
    assert.equal(await root.locator("p").nth(1).innerText(),"词条一新增!");
  });
  await check("end of file and empty document", async () => {
    await reset("source", "");
    await source.fill("结尾");
    await mode("ir");
    await key.type("1");
    await mode("split");
    await key.type("2");
    assert.equal((await markdown()).trim(),"结尾12");
    await preview.getByText("结尾12").waitFor();
  });
  await check("no edits on CRLF and BOM round trip", async () => {
    const raw = "\ufeff# 正文\r\n\r\n- [x] 第一项\r\n- [ ] 第二项\r\n";
    await reset("ir",raw);
    for (const name of ["source","split","ir"]) await mode(name);
    await page.waitForTimeout(1050);
    assert.equal((await state()).dirty,false);
    await page.evaluate(() => window.__appTest.save());
    assert.equal(fs.readFileSync(file,"utf8"),raw);
  });
  await check("split preview refresh after switching file", async () => {
    await reset("split");
    await preview.locator("table").waitFor();
    const other = path.join(tmp,"other.md");
    fs.writeFileSync(other,"# 新文件\n\n唯一内容\n");
    await page.evaluate(f => window.__appTest.openFile(f), other);
    await preview.getByText("唯一内容").waitFor();
    assert.equal(await preview.locator("table").count(),0);
    assert.equal((await state()).dirty,false);
  });
  await check("rapid shortcuts and preview",async () => {
    await reset("ir");
    const before = await markdown();
    for (const name of ["split","ir","source","split","source","ir","split"]) await mode(name,true);
    await preview.locator("table").first().waitFor();
    await page.waitForTimeout(900);
    assert.ok(await markdown() === before);
    assert.equal((await state()).dirty,false);
    assert.equal(await preview.locator("h1").count(),1);
  });
  assert.deepEqual(errors, []);
} finally {
  await app.evaluate(({dialog}) => { dialog.showMessageBox = async () => ({ response: 1 }); });
  await app.close();
  fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5});
}
