import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-ime-"));
const file = path.join(tmp, "heading.md");
const original = "# Overview\n\nTail\n";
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
  const first = root.locator("h1").first();
  const markdown = () => page.evaluate(() => window.__appTest.getState().markdown);
  await first.waitFor();
  const cdp = await page.context().newCDPSession(page);
  await root.evaluate((el) => {
    window.__imeState = { active: false };
    el.addEventListener("compositionstart", () => { window.__imeState.active = true; });
    el.addEventListener("compositionend", () => { window.__imeState.active = false; });
  });

  const compose = text => cdp.send("Input.imeSetComposition", {
    text, selectionStart: text.length, selectionEnd: text.length,
  });
  await page.waitForFunction(() => !!window.checkAppUpdates);
  for (const mode of ["enter", "click", "tail"]) {
    await page.evaluate(f => window.__appTest.openFile(f), file);
    await root.locator("p").last().click();
    await key.press("End");
    if (mode === "enter") await key.press("Enter");
    if (mode === "click") await root.click({position: {x:150, y:270}});
    for (const text of ["C", "Cu", "Cur", "Current"]) {
      // Some process keys report isComposing=false before compositionend. Make
      // sure Chromium has actually started the composition before simulating it.
      await page.waitForTimeout(90);
      if (text === "Cur") {
        await page.waitForFunction(() => window.__imeState?.active === true, null, { timeout: 3000 });
        await root.evaluate(el => el.dispatchEvent(new KeyboardEvent("keydown", {
          key:"Process", keyCode:229, code:"KeyR", bubbles:true, cancelable:true, isComposing:false,
        })));
      }
      await compose(text);
      await page.waitForFunction(() => window.__imeState?.active === true, null, { timeout: 3000 });
      if (text === "Cur") await page.waitForTimeout(950);
      const result = await root.evaluate(el => {
        const sel = getSelection();
        const last = el.lastElementChild;
        const prefix = document.createRange();
        prefix.selectNodeContents(last);
        if (!last.contains(sel.focusNode)) return null;
        prefix.setEnd(sel.focusNode, sel.focusOffset);
        return prefix.toString().replaceAll("\u200b", "");
      });
      assert.equal(result, (mode === "tail" ? "Tail" : "") + text, mode);
    }
    await cdp.send("Input.insertText", {text:"Current"});
    await key.type("!");
    const expected = "# Overview\n\nTail" + (mode === "tail" ? "" : "\n\n") + "Current!";
    assert.equal((await markdown()).trim(), expected);
    await page.evaluate(() => window.__appTest.save());
    assert.equal(fs.readFileSync(file,"utf8").replaceAll("\r","").trim(), expected);
    fs.writeFileSync(file, original);
  }
  // Keep the final paragraph and viewport stable in a scrollable document.
  const longText = "# 文档\n\n" + "已有正文\n\n".repeat(60) + "尾部";
  fs.writeFileSync(file, longText + "\n");
  await page.evaluate(f => window.__appTest.openFile(f), file);
  await root.locator("p").last().click();
  await key.press("End");
  await key.press("Enter");
  for (const text of ["C","Cu","Cur","Current"]) {
    await compose(text);
    await page.waitForTimeout(text === "Cur" ? 900 : 100);
    assert.ok(await root.evaluate(el => {
      const last = el.lastElementChild;
      const bounds = last.getBoundingClientRect();
      return last.contains(getSelection().focusNode) && bounds.top < el.getBoundingClientRect().bottom &&
        bounds.bottom > el.getBoundingClientRect().top;
    }), "caret should stay visible at the end");
  }
  await cdp.send("Input.insertText", {text:"Current"});
  await compose("zhongwen");
  await cdp.send("Input.insertText", {text:"中文"});
  assert.equal((await markdown()).trim(), longText + "\n\nCurrent中文");
  await page.evaluate(() => window.__appTest.save());
  console.log("IME COMPOSITION TESTS PASSED");
} finally {
  await app.evaluate(({dialog}) => { dialog.showMessageBox = async () => ({ response: 1 }); });
  await app.close();
  fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5});
}
