import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { _electron as electron } from "playwright-core";
import JSZip from "jszip";
import XLSX from "@e965/xlsx";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typora-formats-"));
const folder = path.join(tmp, "docs");
fs.mkdirSync(folder);
const file = ext => path.join(folder, "sample." + ext);
const text = ["log", "json", "xml", "sql", "yaml", "yml", "properties"];
const raw = "\ufeff# 标题\r\n**literal**  ";
let app;
try {
  for (const ext of text) fs.writeFileSync(file(ext), raw);
  fs.writeFileSync(file("md"), "# Sample\n\nTest PDF");
  fs.writeFileSync(file("csv"), "代码,内容\n001,中文\n");
  fs.writeFileSync(path.join(folder, "bad.txt"), Buffer.from([255, 254, 0, 1]));
  fs.writeFileSync(path.join(folder, "bad.docx"), "bad");
  const book = XLSX.utils.book_new();
  const first = XLSX.utils.aoa_to_sheet([["合并", ""], ["ABC", 123]]);
  first["!merges"] = [XLSX.utils.decode_range("A1:B1")];
  XLSX.utils.book_append_sheet(book, first, "首页");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Second"]]), "明细");
  for (const ext of ["xlsx","xls"]) fs.writeFileSync(file(ext), XLSX.write(book, { type: "buffer", bookType: ext }));
  const doc = new JSZip();
  doc.file("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>正文</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>单元格</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>');
  fs.writeFileSync(file("docx"), await doc.generateAsync({type:"nodebuffer"}));
  const exe = process.env.APPTYPORA_TEST_EXE;
  app = await electron.launch({
    executablePath: exe || path.resolve("node_modules/electron/dist/electron.exe"),
    args: exe ? [] : ["."],
    env: { ...process.env, APPTYPORA_TEST: "1", APPTYPORA_USER_DATA: path.join(tmp,"profile"),
      APPTYPORA_TEST_FOLDER: folder, APPTYPORA_TEST_FILE: file("log") },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
  page.on("console", msg => { if (msg.type() === "error") console.error(msg.text()); });
  page.setDefaultTimeout(8000);
  const open = name => page.evaluate(p => window.__appTest.openFile(p), name);
  const input = page.locator("#plain-text");
  await input.waitFor();
  assert.equal(await input.inputValue(), raw.slice(1).replace("\r",""));
  await page.keyboard.press("Control+h");
  await page.fill("#find-input","literal");
  await page.fill("#replace-input","changed");
  await page.click("#replace-all");
  assert.equal(await input.inputValue(), "# 标题\n**changed**  ");
  await page.click("#find-close");
  for (const ext of text) {
    assert.ok(await open(file(ext)), ext);
    await input.fill("# 标题\n**literal**  !");
    assert.ok(await page.evaluate(() => window.__appTest.save()));
    assert.equal(fs.readFileSync(file(ext),"utf8"), raw + "!");
  }
  assert.equal(await open(path.join(folder,"bad.txt")), false);
  assert.equal(await open(path.join(folder,"bad.docx")), false);
  assert.equal(await input.inputValue(), "# 标题\n**literal**  !");
  console.log("Plain text, BOM, CRLF, failed open: OK");
  const pdf = await app.evaluate(async ({ BrowserWindow }, pages) => {
    const win = new BrowserWindow({show:false});
    const body = Array.from({ length: pages }, (_, index) =>
      `<h1 style="${index ? "break-before:page;" : ""}">PDF Sample ${index + 1}</h1><p>Body ${index + 1}</p>`).join("");
    await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(`<!doctype html><meta charset="utf-8">${body}`));
    const result = await win.webContents.printToPDF({});
    win.destroy();
    return result.toString("base64");
  }, 8);
  fs.writeFileSync(file("pdf"), Buffer.from(pdf,"base64"));
  for (const ext of ["docx","xlsx","xls","csv","pdf"]) {
    const original = fs.readFileSync(file(ext));
    assert.ok(await open(file(ext)), ext + ": " + await page.locator("body").innerText().then(s=>s.slice(-150)));
    assert.ok(await page.locator("#btn-save").isHidden());
    assert.ok(await page.locator("#editor-host").isHidden());
    assert.equal(await page.evaluate(() => window.__appTest.save(true)), false);
    assert.equal(await page.evaluate(p => window.api.writeFile(p,"test").then(()=>true,()=>false),file(ext)),false);
    await page.keyboard.press("Control+s");
    assert.deepEqual(fs.readFileSync(file(ext)), original);
    if (ext === "docx") {
      assert.equal(await page.locator(".word td").innerText(), "单元格");
      assert.equal(await page.locator("#editor-width-controls").isHidden(), false);
    } else {
      assert.equal(await page.locator("#editor-width-controls").isHidden(), true);
    }
    if (ext.startsWith("xls")) {
      assert.equal(await page.locator(".sheet td").first().getAttribute("colspan"), "2");
      await page.locator("#reader select").selectOption({index:1});
      await page.locator(".sheet td:text-is('Second')").waitFor();
    }
    if (ext === "csv") assert.match(await page.locator(".sheet").innerText(), /001.*中文/);
    if (ext === "pdf") {
      const firstText = page.locator('.pdf-paper[data-page-number="1"] .textLayer');
      await page.waitForFunction(() =>
        document.querySelector('.pdf-paper[data-page-number="1"] .textLayer')?.textContent.includes("PDF Sample 1"));
      assert.match(await firstText.textContent(), /PDF Sample 1/);
      assert.equal(await page.locator(".pdf-paper").count(), 8, "all PDF pages should be laid out");
      assert.equal(await page.locator('.pdf-paper[data-page-number="8"] canvas').count(), 0,
        "far pages should stay lazy until scrolled near");
      const reader = page.locator("#reader .reader-content");
      const pageInput = page.locator('#reader input[aria-label="页码"]');
      await page.locator("#reader").getByRole("button", { name: "下一页", exact: true }).click();
      await page.waitForFunction(() => {
        const el = document.querySelector("#reader .reader-content");
        return el && el.scrollTop > 200;
      });
      assert.equal(await pageInput.inputValue(), "2", "page indicator should follow page jumps");
      await pageInput.fill("6");
      await pageInput.dispatchEvent("change");
      await pageInput.blur();
      const sixth = page.locator('.pdf-paper[data-page-number="6"] .textLayer');
      await page.waitForFunction(() =>
        document.querySelector('.pdf-paper[data-page-number="6"] .textLayer')?.textContent.includes("PDF Sample 6"));
      assert.match(await sixth.textContent(), /PDF Sample 6/);
      assert.equal(await pageInput.inputValue(), "6");
      await reader.evaluate(el => { el.scrollTop = el.scrollHeight; });
      const eighth = page.locator('.pdf-paper[data-page-number="8"] .textLayer');
      await page.waitForFunction(() =>
        document.querySelector('.pdf-paper[data-page-number="8"] .textLayer')?.textContent.includes("PDF Sample 8"));
      assert.match(await eighth.textContent(), /PDF Sample 8/);
      await page.waitForFunction(() => document.querySelector('#reader input[aria-label="页码"]')?.value === "8");
      const widthBefore = await page.locator('.pdf-paper[data-page-number="8"]')
        .evaluate(el => el.getBoundingClientRect().width);
      await page.locator("#reader").getByRole("button", { name: "+", exact: true }).click();
      await page.waitForFunction((before) => {
        const el = document.querySelector('.pdf-paper[data-page-number="8"]');
        return el && el.getBoundingClientRect().width > before + 10;
      }, widthBefore);
      assert.equal(await page.locator(".pdf-paper").count(), 8);
      assert.equal(await pageInput.inputValue(), "8", "zooming should keep the reading position");
      await page.locator("#reader").getByRole("button", { name: "适应宽度", exact: true }).click();
      await page.waitForFunction(() => {
        const content = document.querySelector("#reader .reader-content");
        const paper = document.querySelector(".pdf-paper");
        if (!content || !paper) return false;
        return paper.getBoundingClientRect().width <= content.clientWidth - 30;
      });
      await reader.evaluate(el => { el.scrollTop = 0; });
      await page.waitForFunction(() => document.querySelector('#reader input[aria-label="页码"]')?.value === "1");
    }
    console.log(ext, "preview and write protection: OK");
  }
  await page.locator(".workspace-root > .tree-row").click();
  await page.locator('#file-tree .tree-label:text-is("sample.xlsx")').click();
  await page.locator(".sheet td").first().waitFor();
  await page.locator('#recent-list .recent-name:text-is("sample.pdf")').click();
  await page.locator(".pdf canvas").first().waitFor();
  await page.locator('#file-tree .tree-label:text-is("sample.log")').click();
  await input.waitFor();
  assert.equal(await input.inputValue(), "# 标题\n**literal**  !");
  assert.ok(await open(file("md")));
  await page.locator("#editor-host").waitFor();
  assert.ok(await page.locator("#btn-save").isVisible());
  assert.deepEqual(errors, []);
  console.log("FORMAT TESTS PASSED");
} finally {
  if (app) await app.close();
  fs.rmSync(tmp,{recursive:true,force:true});
}
