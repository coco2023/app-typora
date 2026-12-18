"use strict";

window.prepareReader = async function (kind, bytes, path) {
  const node = (tag, text) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  };
  const tools = node("div");
  tools.className = "reader-tools";
  const content = node("div");
  content.className = "reader-content " + kind;
  const status = node("span");
  const button = (label, fn) => {
    const el = node("button", label);
    el.onclick = async () => {
      try { await fn(); } catch (error) { status.textContent = error.message; }
    };
    tools.append(el);
    return el;
  };
  tools.append(node("strong", formats.extension(path).toUpperCase() + " · 只读"));
  let dispose = () => {};

  async function pdf() {
    const base = new URL("../../vendor/readers/pdfjs-dist/", location.href).href;
    const lib = await import(base + "build/pdf.min.mjs");
    lib.GlobalWorkerOptions.workerSrc = base + "build/pdf.worker.min.mjs";
    const task = lib.getDocument({ data: bytes, isEvalSupported: false, cMapUrl: base + "cmaps/",
      cMapPacked: true, standardFontDataUrl: base + "standard_fonts/", wasmUrl: base + "wasm/" });
    dispose = () => task.destroy().catch(() => {});
    const doc = await task.promise;
    let current = 1, scale = 1.25, busy = false;
    const prev = button("上一页", () => draw(current - 1));
    const page = node("input");
    page.type = "number";
    page.min = 1;
    page.max = doc.numPages;
    page.setAttribute("aria-label", "页码");
    page.onchange = () => draw(Number(page.value)).catch(error => status.textContent = error.message);
    tools.append(page, node("span", "/ " + doc.numPages));
    const next = button("下一页", () => draw(current + 1));
    button("−", () => draw(current, scale - 0.25));
    button("+", () => draw(current, scale + 0.25));
    button("适应宽度", () => draw(current, 0));
    async function draw(number, zoom = scale) {
      if (busy) return;
      busy = true;
      try {
        number = Math.max(1, Math.min(doc.numPages, Math.round(number) || 1));
        const p = await doc.getPage(number);
        const normal = p.getViewport({ scale: 1 });
        zoom = Math.min(4, Math.max(0.25, zoom || (content.clientWidth - 48) / normal.width));
        const viewport = p.getViewport({ scale: zoom });
        const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(12000000 / (viewport.width * viewport.height)));
        const paper = node("div");
        paper.className = "pdf-paper";
        paper.style.width = viewport.width + "px";
        paper.style.height = viewport.height + "px";
        paper.style.setProperty("--total-scale-factor", zoom);
        const canvas = node("canvas");
        canvas.width = Math.ceil(viewport.width * ratio);
        canvas.height = Math.ceil(viewport.height * ratio);
        const text = node("div");
        text.className = "textLayer";
        paper.append(canvas, text);
        await p.render({ canvasContext: canvas.getContext("2d"), viewport, transform: [ratio,0,0,ratio,0,0] }).promise;
        await new lib.TextLayer({ textContentSource: await p.getTextContent(), container: text, viewport }).render();
        content.replaceChildren(paper);
        content.dispatchEvent(new Event("pagechange"));
        content.scrollTo(0, 0);
        current = number;
        scale = zoom;
        page.value = number;
        prev.disabled = number === 1;
        next.disabled = number === doc.numPages;
        status.textContent = Math.round(zoom * 100) + "%";
        p.cleanup();
      } finally { busy = false; }
    }
    await draw(1);
  }

  async function word() {
    const zip = await JSZip.loadAsync(bytes);
    async function xml(name) {
      const file = zip.file(name);
      if (!file) throw new Error("缺少 Word 正文");
      const doc = new DOMParser().parseFromString(await file.async("string"), "application/xml");
      if (doc.querySelector("parsererror")) throw new Error("无效的 DOCX 文档");
      return doc;
    }
    const doc = await xml("word/document.xml");
    const urls = new Map();
    dispose = () => urls.forEach(url => URL.revokeObjectURL(url));
    const rels = "word/_rels/document.xml.rels";
    if (zip.file(rels)) {
      for (const rel of (await xml(rels)).getElementsByTagNameNS("*", "Relationship")) {
        const target = rel.getAttribute("Target");
        if (rel.getAttribute("TargetMode") === "External" || !/^media\/[^/]+\.(png|jpe?g|gif|webp)$/i.test(target)) continue;
        const image = zip.file("word/" + target);
        if (image) urls.set(rel.getAttribute("Id"), URL.createObjectURL(await image.async("blob")));
      }
    }
    const tags = new Map([["p","p"], ["r","span"], ["tbl","table"], ["tr","tr"], ["tc","td"]]);
    function append(parent, source) {
      for (const child of source.children) {
        const tag = child.localName;
        if (tag === "t") { parent.append(child.textContent); continue; }
        if (tag === "tab") { parent.append("\t"); continue; }
        if (tag === "br" || tag === "cr") { parent.append(node("br")); continue; }
        if (tag === "blip") {
          const url = urls.get(child.getAttribute("r:embed"));
          if (url) { const img = node("img"); img.src = url; parent.append(img); }
          continue;
        }
        if (["del","instrText","pPr","rPr","Fallback"].includes(tag)) continue;
        const html = tags.get(tag);
        if (!html) { append(parent, child); continue; }
        const el = node(html);
        if (tag === "p") {
          const style = child.getElementsByTagNameNS("*","pStyle")[0]?.getAttribute("w:val");
          if (/^(Heading|Title|标题)/i.test(style)) el.className = "word-heading";
        }
        if (tag === "r") {
          if (child.getElementsByTagNameNS("*","b").length) el.style.fontWeight = "bold";
          if (child.getElementsByTagNameNS("*","i").length) el.style.fontStyle = "italic";
        }
        append(el, child);
        parent.append(el);
      }
    }
    const paper = node("article");
    append(paper, doc.getElementsByTagNameNS("*","body")[0]);
    content.append(paper);
  }

  async function sheet() {
    const worker = new Worker(new URL("./sheet-worker.js", location.href));
    dispose = () => worker.terminate();
    const select = node("select");
    select.setAttribute("aria-label", "工作表");
    tools.append(select);
    let row = 0, col = 0;
    const prev = button("上页", () => load(row - 200, col));
    const next = button("下页", () => load(row + 200, col));
    const left = button("前 50 列", () => load(row, col - 50));
    const right = button("后 50 列", () => load(row, col + 50));
    function load(r, c) {
      worker.postMessage({ index: select.selectedIndex, row: r, col: c });
    }
    select.onchange = () => load(0, 0);
    await new Promise((resolve, reject) => {
      worker.onerror = () => reject(new Error("工作表解析失败"));
      worker.onmessage = ({ data }) => {
        if (data.error) { status.textContent = data.error; reject(new Error(data.error)); return; }
        if (data.names) {
          data.names.forEach(name => select.append(node("option", name)));
          load(0, 0);
          return;
        }
        row = data.row;
        col = data.col;
        const table = node("table");
        const header = table.createTHead().insertRow();
        for (const name of ["", ...data.columns]) header.append(node("th", name));
        const body = table.createTBody();
        data.rows.forEach((cells, i) => {
          const tr = body.insertRow();
          tr.append(node("th", row + i + 1));
          for (const cell of cells) {
            if (!cell) continue;
            const td = node("td", cell.value);
            td.colSpan = cell.width || 1;
            td.rowSpan = cell.height || 1;
            tr.append(td);
          }
        });
        content.replaceChildren(table);
        content.dispatchEvent(new Event("pagechange"));
        content.scrollTo(0, 0);
        prev.disabled = !row;
        next.disabled = row + 200 >= data.height;
        left.hidden = right.hidden = data.width <= 50;
        left.disabled = !col;
        right.disabled = col + 50 >= data.width;
        status.textContent = data.height + " 行 × " + data.width + " 列";
        resolve();
      };
      worker.postMessage({ bytes, csv: formats.extension(path) === "csv" }, [bytes.buffer]);
    });
  }

  try {
    await ({ word, pdf, sheet })[kind]();
    tools.append(status);
    return { tools, content, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
};
