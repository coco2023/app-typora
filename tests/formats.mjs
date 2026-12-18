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
  const pdf = await app.evaluate(async ({ BrowserWindow }) => {
    const win = new BrowserWindow({show:false});
    await win.loadURL("data:text/html,<h1>PDF Sample</h1><p style='break-before:page'>Next</p>");
    const result = await win.webContents.printToPDF({});
    win.destroy();
    return result.toString("base64");
  });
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
      assert.ok(await page.locator(".pdf canvas").isVisible());
      assert.match(await page.locator(".textLayer").textContent(), /PDF Sample/);
      await page.getByRole("button",{name:"下一页"}).click();
      await page.waitForFunction(() => document.querySelector(".textLayer")?.textContent.includes("Next"));
    }
    console.log(ext, "preview and write protection: OK");
  }
  await page.locator(".workspace-root > .tree-row").click();
  await page.locator('#file-tree .tree-label:text-is("sample.xlsx")').click();
  await page.locator(".sheet td").first().waitFor();
  await page.locator('#recent-list .recent-name:text-is("sample.pdf")').click();
  await page.locator(".pdf canvas").waitFor();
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
