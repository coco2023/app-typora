"use strict";

window.createRightFind = function (root, activeTab, closeMainFind) {
  const bar = root.querySelector("#rd-find");
  const input = bar.querySelector("input");
  const count = bar.querySelector("#rd-find-count");
  const [prev, next, dismiss] = bar.querySelectorAll("button");
  let right = false, matches = [], index = -1, generation = 0, timer;
  let reader, web, pendingPage;
  const track = event => { right = root.contains(event.target); };
  document.addEventListener("pointerdown", track, true);
  document.addEventListener("focusin", track, true);

  function clear() {
    generation++;
    clearTimeout(timer);
    matches = [];
    index = -1;
    pendingPage = null;
    CSS.highlights.delete("rd-match");
    CSS.highlights.delete("rd-current");
    count.textContent = "0/0";
  }

  function close() {
    if (bar.hidden) return;
    clear();
    if (web) window.api.rightBrowser.find(web, "", 0).catch(() => {});
    reader?.removeEventListener("pagechange", pageChanged);
    reader = web = null;
    bar.hidden = true;
  }

  // Syntax highlighting and Markdown emphasis split one phrase across inline elements.
  function ranges(container, query) {
    const result = [];
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const pattern = new RegExp(RegExp.escape(query), "gi");
    let block, text = "", parts = [];
    function flush() {
      let i = 0;
      for (const hit of text.matchAll(pattern)) {
        const end = hit.index + hit[0].length;
        while (parts[i].end <= hit.index) i++;
        const range = new Range();
        range.setStart(parts[i].node, hit.index - parts[i].start);
        while (parts[i].end < end) i++;
        range.setEnd(parts[i].node, end - parts[i].start);
        result.push(range);
      }
      text = "";
      parts = [];
    }
    for (let node; (node = walker.nextNode());) {
      const parent = node.parentElement;
      if (!node.length || parent.closest("script,style,[hidden],.vditor-copy") || !parent.checkVisibility({ visibilityProperty: true })) continue;
      const group = parent.closest("p,li,td,th,h1,h2,h3,h4,h5,h6,pre,div");
      if (group !== block) flush();
      block = group;
      parts.push({ node, start: text.length, end: text.length + node.length });
      text += node.data;
    }
    flush();
    return result;
  }

  function reveal(range) {
    CSS.highlights.set("rd-current", new Highlight(range));
    for (let el = range.startContainer.parentElement; el && el !== root; el = el.parentElement) {
      const rect = range.getBoundingClientRect(), box = el.getBoundingClientRect();
      if (el.scrollHeight > el.clientHeight && (rect.top < box.top || rect.bottom > box.bottom))
        el.scrollTop += rect.top - box.top - el.clientHeight / 2;
      if (el.scrollWidth > el.clientWidth && (rect.left < box.left || rect.right > box.right))
        el.scrollLeft += rect.left - box.left - el.clientWidth / 2;
    }
  }

  function pageChanged() {
    if (reader?.sheetMatches) {
      if (!pendingPage) return;
      const { index, r, c, ordinal } = pendingPage;
      const cell = reader.querySelector('[data-cell="' + [index, r, c].join("-") + '"]');
      if (cell) {
        pendingPage = null;
        const range = ranges(cell, input.value)[ordinal];
        if (range) reveal(range);
      }
      return;
    }
    if (!pendingPage) return;
    const range = ranges(pendingPage.paper, input.value)[pendingPage.ordinal];
    if (range) {
      pendingPage = null;
      reveal(range);
    }
  }

  function select(n) {
    if (!matches.length) return;
    index = (n + matches.length) % matches.length;
    count.textContent = (index + 1) + "/" + matches.length;
    const match = matches[index];
    if (reader.sheetMatches) {
      pendingPage = match;
      return reader.showCell(match);
    }
    if (!match.paper) return reveal(match);
    pendingPage = match;
    CSS.highlights.delete("rd-current");
    reader.goToPage(match.page);
    pageChanged();
  }

  async function search() {
    clear();
    const token = generation, query = input.value;
    if (web) return window.api.rightBrowser.find(web, query, 0).catch(() => {});
    if (!reader || !query) return;
    if (reader.sheetMatches) {
      count.textContent = "搜索中";
      try {
        const hits = await reader.sheetMatches(query);
        if (token !== generation) return;
        matches = hits;
        count.textContent = "0/0";
      } catch {
        if (token === generation) count.textContent = "搜索失败";
        return;
      }
    } else if (reader.pdfText) {
      count.textContent = "搜索中";
      const hits = [];
      try {
        for (const paper of reader.querySelectorAll(".pdf-paper")) {
          const page = Number(paper.dataset.pageNumber);
          const text = await reader.pdfText(page);
          if (token !== generation) return;
          let ordinal = 0;
          for (const hit of text.matchAll(new RegExp(RegExp.escape(query), "gi")))
            hits.push({ paper, page, ordinal: ordinal++ });
        }
      } catch {
        if (token === generation) count.textContent = "搜索失败";
        return;
      }
      matches = hits;
      count.textContent = "0/0";
    } else {
      matches = ranges(reader, query);
      const highlights = new Highlight();
      for (const range of matches) highlights.add(range);
      CSS.highlights.set("rd-match", highlights);
    }
    select(0);
  }

  function open() {
    if (!right || root.hidden) return false;
    closeMainFind();
    const tab = activeTab();
    if (bar.hidden) {
      web = tab?.type === "web" && tab.url && !tab.errorText ? tab.id : null;
      reader = tab?.panel.querySelector(".rd-code-pre, .rd-markdown, .reader-content");
      reader?.addEventListener("pagechange", pageChanged);
      bar.hidden = false;
      search();
    }
    input.focus();
    input.select();
    return true;
  }

  function step(direction) {
    if (!right || root.hidden) return false;
    if (bar.hidden) return open();
    if (web && input.value) window.api.rightBrowser.find(web, input.value, direction).catch(() => {});
    else select(index + direction);
    return true;
  }

  function handle(event) {
    if (event.type === "focus") right = true;
    else if (event.type === "find-open") { right = true; open(); }
    else if (event.type === "find-result" && web === event.tabId)
      count.textContent = Math.max(0, event.current) + "/" + event.total;
    else return false;
    return true;
  }

  input.oninput = () => {
    clear();
    timer = setTimeout(search, 100);
  };
  bar.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === "Escape") close();
    else if (event.key === "Enter" && event.target === input) step(event.shiftKey ? -1 : 1);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  prev.onclick = () => step(-1);
  next.onclick = () => step(1);
  dismiss.onclick = close;
  return { open, close, step, handle, focused: () => right && !root.hidden, destroy() {
    close();
    document.removeEventListener("pointerdown", track, true);
    document.removeEventListener("focusin", track, true);
  } };
};
