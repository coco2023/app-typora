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
    const entries = [];
    const renderQueue = [];
    const entryByPaper = new Map();
    const RENDER_MARGIN = 800;
    const RELEASE_DELAY = 1500;
    const MAX_RENDER = 2;
    let disposed = false;
    let doc = null;
    let scale = 1.25;
    let current = 1;
    let fitWidth = false;
    let renderActive = 0;
    let observer = null;
    let resizeObserver = null;
    let scrollFrame = 0;
    let resizeFrame = 0;
    let layoutValid = false;
    let stackTop = 0;
    let layoutTops = [];
    let pageInput = null;
    let prev = null;
    let next = null;
    let onScroll = null;
    let lastCurrent = 0;

    dispose = () => {
      disposed = true;
      observer?.disconnect();
      resizeObserver?.disconnect();
      window.cancelAnimationFrame(scrollFrame);
      window.cancelAnimationFrame(resizeFrame);
      if (onScroll) content.removeEventListener("scroll", onScroll);
      for (const entry of entries) {
        window.clearTimeout(entry.releaseTimer);
        entry.token++;
        try { entry.renderTask?.cancel(); } catch {}
        try { entry.textLayer?.cancel(); } catch {}
        entry.paper.replaceChildren();
      }
      renderQueue.length = 0;
      content.replaceChildren();
      if (doc) doc.destroy().catch(() => {});
      else task.destroy().catch(() => {});
    };

    doc = await task.promise;

    // Read every page's dimensions once so all pages can be laid out before rendering.
    const pageSizes = new Array(doc.numPages);
    for (let start = 0; start < doc.numPages; start += 32) {
      const batch = Math.min(32, doc.numPages - start);
      await Promise.all(Array.from({ length: batch }, (_, index) => {
        const number = start + index + 1;
        return doc.getPage(number).then((pdfPage) => {
          const viewport = pdfPage.getViewport({ scale: 1 });
          pageSizes[number - 1] = { width: viewport.width, height: viewport.height };
          pdfPage.cleanup();
        });
      }));
    }
    if (disposed) return;
    const maxPageWidth = Math.max(...pageSizes.map(size => size.width));

    const stack = node("div");
    stack.className = "pdf-pages";
    content.append(stack);

    for (let index = 0; index < doc.numPages; index++) {
      const paper = node("div");
      paper.className = "pdf-paper";
      paper.dataset.pageNumber = String(index + 1);
      const entry = {
        number: index + 1,
        paper,
        width: pageSizes[index].width,
        height: pageSizes[index].height,
        canvas: null,
        text: null,
        textLayer: null,
        renderTask: null,
        token: 0,
        state: "idle",
        inView: false,
        releaseTimer: 0,
        top: 0,
      };
      entries.push(entry);
      entryByPaper.set(paper, entry);
      stack.append(paper);
    }

    pageInput = node("input");
    pageInput.type = "number";
    pageInput.min = 1;
    pageInput.max = doc.numPages;
    pageInput.value = 1;
    pageInput.setAttribute("aria-label", "页码");
    pageInput.onchange = () => goToPage(Number(pageInput.value));
    pageInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      goToPage(Number(pageInput.value));
      pageInput.blur();
    });

    prev = button("上一页", () => goToPage(current - 1));
    tools.append(pageInput, node("span", "/ " + doc.numPages));
    next = button("下一页", () => goToPage(current + 1));
    button("−", () => zoomBy(-0.25));
    button("+", () => zoomBy(0.25));
    button("适应宽度", () => fitToWidth());

    function ensureLayout() {
      if (layoutValid || !content.isConnected) return;
      const contentRect = content.getBoundingClientRect();
      const stackRect = stack.getBoundingClientRect();
      stackTop = stackRect.top - contentRect.top + content.scrollTop;
      for (const entry of entries) entry.top = stackTop + entry.paper.offsetTop;
      layoutTops = entries.map(entry => entry.top);
      layoutValid = true;
    }

    function applyScale() {
      for (const entry of entries) {
        entry.paper.style.width = entry.width * scale + "px";
        entry.paper.style.height = entry.height * scale + "px";
        entry.paper.style.setProperty("--total-scale-factor", scale);
      }
      layoutValid = false;
      ensureLayout();
      status.textContent = Math.round(scale * 100) + "%";
    }

    function clearEntry(entry) {
      window.clearTimeout(entry.releaseTimer);
      entry.releaseTimer = 0;
      entry.token++;
      try { entry.renderTask?.cancel(); } catch {}
      entry.renderTask = null;
      try { entry.textLayer?.cancel(); } catch {}
      entry.textLayer = null;
      entry.paper.replaceChildren();
      entry.canvas = null;
      entry.text = null;
      entry.state = "idle";
    }

    function resetRendering() {
      renderQueue.length = 0;
      for (const entry of entries) clearEntry(entry);
    }

    function pageIndexAt(y) {
      let low = 0, high = layoutTops.length - 1, result = 0;
      while (low <= high) {
        const mid = (low + high) >> 1;
        if (layoutTops[mid] <= y) { result = mid; low = mid + 1; }
        else high = mid - 1;
      }
      return result;
    }

    function currentPageIndex() {
      ensureLayout();
      return pageIndexAt(content.scrollTop + content.clientHeight / 2);
    }

    function captureAnchor() {
      const index = currentPageIndex();
      const entry = entries[index];
      if (!entry) return null;
      const center = content.scrollTop + content.clientHeight / 2;
      return { index, fraction: (center - entry.top) / (entry.height * scale || 1) };
    }

    function restoreAnchor(anchor) {
      const entry = entries[anchor.index];
      if (!entry) return;
      const fraction = Math.min(1, Math.max(0, anchor.fraction));
      content.scrollTop = entry.top + fraction * entry.height * scale - content.clientHeight / 2;
    }

    function setScale(nextScale, { anchor = true } = {}) {
      nextScale = Math.round(Math.min(4, Math.max(0.25, nextScale)) * 100) / 100;
      if (Math.abs(nextScale - scale) < 0.001) return;
      const anchorState = anchor && content.isConnected ? captureAnchor() : null;
      scale = nextScale;
      resetRendering();
      applyScale();
      if (anchorState) restoreAnchor(anchorState);
      updateCurrent();
      renderNearby();
    }

    function zoomBy(delta) {
      fitWidth = false;
      setScale(scale + delta);
    }

    function fitToWidth() {
      fitWidth = true;
      if (!content.isConnected || content.clientWidth < 80) return;
      setScale((content.clientWidth - 40) / maxPageWidth);
    }

    function updateCurrent() {
      if (!entries.length) return;
      current = currentPageIndex() + 1;
      if (pageInput && document.activeElement !== pageInput) pageInput.value = String(current);
      if (prev) prev.disabled = current <= 1;
      if (next) next.disabled = current >= doc.numPages;
    }

    // Search virtual pages without rendering a canvas for every page.
    const pageText = new Map();
    content.pdfText = async number => {
      if (!pageText.has(number)) {
        const page = await doc.getPage(number);
        const data = await page.getTextContent();
        pageText.set(number, data.items.map(item => item.str || "").join(""));
      }
      return pageText.get(number);
    };
    content.goToPage = goToPage;

    function goToPage(number) {
      ensureLayout();
      const target = Math.max(1, Math.min(doc.numPages, Math.round(number) || 1));
      const entry = entries[target - 1];
      content.scrollTop = entry.top;
      current = target;
      if (pageInput) pageInput.value = String(target);
      prev.disabled = target <= 1;
      next.disabled = target >= doc.numPages;
      renderNearby();
    }

    function enqueue(entry) {
      if (entry.state !== "idle" || disposed) return;
      entry.state = "queued";
      renderQueue.push(entry);
      pumpQueue();
    }

    function pumpQueue() {
      while (renderActive < MAX_RENDER && renderQueue.length) {
        const entry = renderQueue.shift();
        if (!entry || entry.state !== "queued") continue;
        renderActive++;
        renderPage(entry).catch(() => {}).finally(() => {
          renderActive--;
          pumpQueue();
        });
      }
    }

    function renderNearby() {
      if (!content.isConnected) return;
      ensureLayout();
      const top = content.scrollTop - RENDER_MARGIN;
      const bottom = content.scrollTop + content.clientHeight + RENDER_MARGIN;
      for (const entry of entries) {
        if (entry.top + entry.height * scale >= top && entry.top <= bottom) enqueue(entry);
      }
    }

    function scheduleRelease(entry) {
      if (entry.releaseTimer || disposed) return;
      entry.releaseTimer = window.setTimeout(() => {
        entry.releaseTimer = 0;
        if (disposed || entry.inView || entry.state === "idle") return;
        // Keep loaded pages while searching so match ranges stay valid.
        const findBar = document.getElementById("findbar");
        if (findBar && !findBar.hidden) return;
        const hadText = !!entry.text;
        clearEntry(entry);
        if (hadText) content.dispatchEvent(new Event("pagechange"));
      }, RELEASE_DELAY);
    }

    async function renderPage(entry) {
      entry.state = "rendering";
      const token = entry.token;
      const renderScale = scale;
      let pdfPage = null;
      try {
        pdfPage = await doc.getPage(entry.number);
        if (token !== entry.token || disposed || renderScale !== scale) return;
        const viewport = pdfPage.getViewport({ scale: renderScale });
        const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(12000000 / (viewport.width * viewport.height))) || 1;
        const canvas = node("canvas");
        canvas.width = Math.ceil(viewport.width * ratio);
        canvas.height = Math.ceil(viewport.height * ratio);
        const text = node("div");
        text.className = "textLayer";
        entry.paper.replaceChildren(canvas, text);
        entry.canvas = canvas;
        entry.text = text;
        const renderTask = pdfPage.render({
          canvasContext: canvas.getContext("2d"),
          viewport,
          transform: [ratio, 0, 0, ratio, 0, 0],
        });
        entry.renderTask = renderTask;
        await renderTask.promise;
        entry.renderTask = null;
        if (token !== entry.token || disposed || renderScale !== scale) return;
        const textLayer = new lib.TextLayer({
          textContentSource: await pdfPage.getTextContent(),
          container: text,
          viewport,
        });
        if (token !== entry.token || disposed || renderScale !== scale) {
          textLayer.cancel();
          return;
        }
        entry.textLayer = textLayer;
        await textLayer.render();
        entry.textLayer = null;
        if (token !== entry.token || disposed || renderScale !== scale) return;
        entry.state = "rendered";
        content.dispatchEvent(new Event("pagechange"));
      } catch (error) {
        if (token === entry.token && !disposed) {
          const cancelled = error?.name === "RenderingCancelledException" || error?.name === "AbortException";
          try { entry.renderTask?.cancel(); } catch {}
          entry.renderTask = null;
          try { entry.textLayer?.cancel(); } catch {}
          entry.textLayer = null;
          entry.paper.replaceChildren();
          entry.canvas = null;
          entry.text = null;
          entry.state = "idle";
          if (!cancelled) status.textContent = "第 " + entry.number + " 页加载失败";
        }
      } finally {
        if (pdfPage) pdfPage.cleanup();
      }
    }

    onScroll = () => {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0;
        ensureLayout();
        updateCurrent();
        if (current !== lastCurrent) {
          lastCurrent = current;
          content.dispatchEvent(new Event("pagechange"));
        }
      });
    };
    content.addEventListener("scroll", onScroll, { passive: true });

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver((records) => {
        for (const record of records) {
          const entry = entryByPaper.get(record.target);
          if (!entry || disposed) continue;
          entry.inView = record.isIntersecting;
          if (record.isIntersecting) {
            window.clearTimeout(entry.releaseTimer);
            entry.releaseTimer = 0;
            ensureLayout();
            enqueue(entry);
          } else {
            scheduleRelease(entry);
          }
        }
        updateCurrent();
      }, { root: content, rootMargin: RENDER_MARGIN + "px 0px" });
      for (const entry of entries) observer.observe(entry.paper);
    }

    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(() => {
        if (!fitWidth || disposed) return;
        window.cancelAnimationFrame(resizeFrame);
        resizeFrame = window.requestAnimationFrame(() => {
          resizeFrame = 0;
          if (!fitWidth || disposed || !content.isConnected || content.clientWidth < 80) return;
          const nextScale = Math.min(4, (content.clientWidth - 40) / maxPageWidth);
          if (Math.abs(nextScale - scale) > 0.005) setScale(nextScale);
        });
      });
      resizeObserver.observe(content);
    }

    applyScale();
    updateCurrent();
    window.requestAnimationFrame(() => {
      if (disposed) return;
      ensureLayout();
      updateCurrent();
      renderNearby();
    });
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
    let request = 0, pending;
    content.sheetMatches = query => new Promise((resolve, reject) => {
      pending?.resolve([]);
      pending = { resolve, reject };
      worker.postMessage({ request: ++request, query });
    });
    content.showCell = hit => {
      select.selectedIndex = hit.index;
      load(Math.floor(hit.r / 200) * 200, Math.floor(hit.c / 50) * 50);
    };
    select.onchange = () => load(0, 0);
    await new Promise((resolve, reject) => {
      worker.onerror = () => reject(new Error("工作表解析失败"));
      worker.onmessage = ({ data }) => {
        if (data.request) {
          if (data.request === request && pending) {
            if (data.error) pending.reject(new Error(data.error));
            else pending.resolve(data.hits);
            pending = null;
          }
          return;
        }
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
          for (const [j, cell] of cells.entries()) {
            if (!cell) continue;
            const td = node("td", cell.value);
            td.dataset.cell = [data.index, row + i, col + j].join("-");
            td.colSpan = cell.width || 1;
            td.rowSpan = cell.height || 1;
            tr.append(td);
          }
        });
        content.replaceChildren(table);
        content.scrollTo(0, 0);
        content.dispatchEvent(new Event("pagechange"));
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
