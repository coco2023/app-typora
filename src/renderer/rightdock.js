"use strict";

(() => {
  const APP_ORIGIN = location.origin && location.origin !== "null" ? location.origin : "app://local";
  const VENDOR_CDN = APP_ORIGIN + "/vendor/vditor";
  const WIDTH_KEY = "--rightdock-width";
  const DEFAULT_WIDTH = 420;
  const MIN_WIDTH = 300;
  const MAX_WIDTH = 720;
  const FEATURES = { project: true, web: true };

  const MARKDOWN_EXT = new Set(["md", "markdown", "mdown", "mkd", "mdwn"]);
  const SHEET_EXT = new Set(["xls", "xlsx", "csv"]);
  const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif"]);
  const TEXT_EXT = new Set(["txt", "log", "json", "jsonc", "xml", "sql", "yaml", "yml", "properties", "ini", "conf", "toml"]);
  const CODE_LANGUAGES = {
    html: "xml", htm: "xml", vue: "xml", svelte: "xml",
    css: "css", scss: "scss", sass: "scss", less: "less",
    js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript",
    ts: "typescript", tsx: "typescript",
    java: "java", kt: "kotlin", kts: "kotlin", scala: "scala",
    py: "python", rb: "ruby", php: "php", go: "go", rs: "rust",
    c: "c", h: "c", cc: "cpp", cpp: "cpp", cxx: "cpp", hpp: "cpp",
    cs: "csharp", swift: "swift", m: "objectivec", mm: "objectivec",
    lua: "lua", r: "r", sql: "sql",
    sh: "bash", bash: "bash", zsh: "bash", bat: "dos", cmd: "dos", ps1: "powershell",
    json: "json", jsonc: "json", xml: "xml", yaml: "yaml", yml: "yaml", toml: "ini",
    ini: "ini", properties: "ini", conf: "ini",
    gradle: "groovy", groovy: "groovy",
  };
  const SPECIAL_NAMES = {
    dockerfile: "dockerfile",
    makefile: "makefile",
    gnumakefile: "makefile",
    ".gitignore": "plaintext",
    ".dockerignore": "plaintext",
    ".npmignore": "plaintext",
    ".env": "properties",
  };
  const IMAGE_TYPES = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
    webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml", avif: "image/avif",
  };
  const PREVIEW_MARKDOWN_CONFIG = {
    autoSpace: false,
    callout: true,
    inlineMath: true,
    paragraphBeginningSpace: false,
    fixTermTypo: false,
    toc: false,
    footnotes: true,
    imageCaption: false,
    codeBlockPreview: true,
    mathBlockPreview: true,
    sanitize: true,
    linkBase: "",
    listStyle: false,
    mark: true,
    gfmAutoLink: true,
    sup: true,
    sub: true,
  };
  const ICON = {
    file: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>',
    code: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6l-5 6 5 6"/><path d="M16 6l5 6-5 6"/></svg>',
    folder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 1 0 0 5M20 4v6h-6"/></svg>',
    collapse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5l7 7-7 7"/><path d="M12 5l7 7-7 7"/></svg>',
    tree: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h6v5H4z"/><path d="M14 3h6v5h-6z"/><path d="M14 16h6v5h-6z"/><path d="M7 10v9h7"/><path d="M7 14h7"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    forward: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></svg>',
  };
  const SEARCH_URL = "https://www.google.com/search?q=";

  function normalizeBrowserInput(value) {
    const text = String(value || "").trim();
    if (!text) return "about:blank";
    if (/^https?:\/\//i.test(text)) return text;
    if (text === "about:blank") return text;
    if (text.startsWith("//")) return "https:" + text;
    if (/^(localhost|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?([/?#].*)?$/i.test(text)) {
      return "http://" + text;
    }
    if (/^[a-z0-9-]+:\d+([/?#].*)?$/i.test(text)) return "http://" + text;
    if (/^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(text)) {
      return (/^[^/?#]+:\d+/.test(text) ? "http://" : "https://") + text;
    }
    return SEARCH_URL + encodeURIComponent(text);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function baseName(filePath) {
    const normalized = String(filePath || "").replace(/[\\/]+$/, "");
    const index = Math.max(normalized.lastIndexOf("\\"), normalized.lastIndexOf("/"));
    return index >= 0 ? normalized.slice(index + 1) : normalized;
  }

  function dirName(filePath) {
    const normalized = String(filePath || "").replace(/[\\/]+$/, "");
    const index = Math.max(normalized.lastIndexOf("\\"), normalized.lastIndexOf("/"));
    return index >= 0 ? normalized.slice(0, index) : "";
  }

  function extensionOf(filePath) {
    const name = baseName(filePath);
    const index = name.lastIndexOf(".");
    return index > 0 ? name.slice(index + 1).toLowerCase() : "";
  }

  function samePath(a, b) {
    return String(a || "").replace(/\//g, "\\").toLowerCase() === String(b || "").replace(/\//g, "\\").toLowerCase();
  }

  function treeKey(filePath) {
    return String(filePath || "").replace(/\//g, "\\").toLowerCase();
  }

  function pathToDocUrl(folderPath) {
    const normalized = String(folderPath || "").replace(/\\/g, "/").replace(/\/+$/, "");
    const segments = normalized.split("/").filter(Boolean);
    return "doc://local/" + segments.map(segment => encodeURIComponent(segment)).join("/") + "/";
  }

  function toDocUrlFile(filePath) {
    const normalized = String(filePath || "").replace(/\\/g, "/");
    const segments = normalized.split("/").filter(Boolean);
    return "doc://local/" + segments.map(segment => encodeURIComponent(segment)).join("/");
  }

  function windowsPathToDocUrl(raw) {
    const match = /^([a-zA-Z]:[\\/][^?#]*)([?#].*)?$/.exec(raw);
    if (!match) return raw;
    return toDocUrlFile(match[1]) + (match[2] || "");
  }

  function resolvePreviewUrl(raw, baseDir) {
    if (!raw) return raw;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw) || raw.startsWith("#")) return raw;
    if (/^[a-zA-Z]:[\\/]/.test(raw)) return windowsPathToDocUrl(raw);
    try {
      return new URL(raw, pathToDocUrl(baseDir)).href;
    } catch {
      return raw;
    }
  }

  function classifyFile(filePath) {
    const name = baseName(filePath).toLowerCase();
    const extension = extensionOf(filePath);
    if (SPECIAL_NAMES[name]) {
      return { kind: "code", language: SPECIAL_NAMES[name] };
    }
    if (MARKDOWN_EXT.has(extension)) return { kind: "markdown" };
    if (extension === "pdf") return { kind: "pdf" };
    if (extension === "docx") return { kind: "word" };
    if (SHEET_EXT.has(extension)) return { kind: "sheet" };
    if (IMAGE_EXT.has(extension)) return { kind: "image" };
    if (CODE_LANGUAGES[extension] || TEXT_EXT.has(extension)) {
      return { kind: "code", language: CODE_LANGUAGES[extension] || "plaintext" };
    }
    return { kind: "unsupported" };
  }

  function themeSpec(theme) {
    if (theme === "dark") {
      return { editorTheme: "dark", contentTheme: "dark", codeTheme: "atom-one-dark", mode: "dark" };
    }
    return { editorTheme: "classic", contentTheme: "light", codeTheme: "github", mode: "light" };
  }

  function createRightDock(options) {
    const api = window.api;
    const root = document.getElementById("rightdock");
    const start = document.getElementById("rightdock-start");
    const panels = document.getElementById("rightdock-panels");
    const tabsEl = document.getElementById("rightdock-tabs");
    const addButton = document.getElementById("rightdock-add");
    const grip = document.getElementById("rightdock-grip");
    if (!root || !start || !panels || !tabsEl || !addButton || !grip) {
      throw new Error("右侧浏览区界面缺失");
    }

    const getTheme = options.getTheme || (() => "light");
    const showToast = options.showToast || (() => {});
    const resolveLocalPath = options.resolveLocalPath || (() => null);
    const onVisibilityChange = options.onVisibilityChange || (() => {});
    const tabs = [];
    let activeId = null;
    let tabCounter = 0;
    let visible = false;
    let currentWidth = readSavedWidth();
    let hljsThemeLink = null;
    let disposed = false;
    let projectTab = null;
    let browserEventOff = null;
    let webSuspendCount = 0;

    function readSavedWidth() {
      const saved = Number(localStorage.getItem(WIDTH_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : DEFAULT_WIDTH;
    }

    function maxWidth() {
      return Math.max(MIN_WIDTH, Math.min(window.innerWidth * 0.52, MAX_WIDTH));
    }

    function clampWidth(value) {
      return Math.min(maxWidth(), Math.max(MIN_WIDTH, Math.round(value)));
    }

    function applyWidth(value = currentWidth) {
      currentWidth = clampWidth(value);
      root.style.width = currentWidth + "px";
    }

    function persistWidth() {
      localStorage.setItem(WIDTH_KEY, String(currentWidth));
    }

    function activeTab() {
      return tabs.find(tab => tab.id === activeId) || null;
    }

    function refreshLayout() {
      applyWidth();
      if (activeTab()?.type === "web") showWebTab(activeTab());
    }

    function actionEnabled(action) {
      return action === "file" || (action === "browser" && FEATURES.web) || (action === "project" && FEATURES.project);
    }

    function syncStartCards(container) {
      for (const card of container.querySelectorAll("[data-rd-action]")) {
        card.disabled = !actionEnabled(card.dataset.rdAction);
      }
    }

    function updateFeatureUi() {
      syncStartCards(start);
    }

    function renderTabs() {
      tabsEl.replaceChildren();
      for (const tab of tabs) {
        const item = el("div", "rd-tab" + (tab.id === activeId ? " active" : ""));
        item.dataset.tabId = tab.id;
        item.setAttribute("role", "tab");
        item.setAttribute("aria-selected", String(tab.id === activeId));
        item.tabIndex = 0;
        item.title = tab.path || tab.url || tab.title || "";
        const icon = el("span", "rd-tab-icon");
        icon.innerHTML = tabIcon(tab);
        const title = el("span", "rd-tab-title", tab.title || "未命名");
        const close = el("button", "rd-tab-close", "×");
        close.type = "button";
        close.setAttribute("aria-label", "关闭标签 " + (tab.title || ""));
        close.title = "关闭标签";
        close.addEventListener("click", event => {
          event.stopPropagation();
          closeTab(tab.id);
        });
        item.append(icon, title, close);
        item.addEventListener("click", () => activateTab(tab.id));
        item.addEventListener("mousedown", event => {
          if (event.button === 1) event.preventDefault(); // Disable Windows auto-scroll.
        });
        item.addEventListener("auxclick", event => {
          if (event.button !== 1) return;
          event.preventDefault();
          event.stopPropagation();
          closeTab(tab.id);
        });
        item.addEventListener("keydown", event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            activateTab(tab.id);
          }
        });
        tabsEl.append(item);
      }
      if (activeId) {
        const active = tabsEl.querySelector('.rd-tab[data-tab-id="' + activeId + '"]');
        active?.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }

    function tabIcon(tab) {
      if (tab.type === "project") return ICON.folder;
      if (tab.type === "web") return ICON.globe;
      if (tab.kind === "code") return ICON.code;
      return ICON.file;
    }

    function syncPanels() {
      start.hidden = tabs.length > 0;
      for (const tab of tabs) {
        tab.panel.hidden = tab.id !== activeId;
      }
      panels.hidden = tabs.length === 0;
    }

    const find = window.createRightFind(root, activeTab, options.closeMainFind);

    function activateTab(id) {
      if (id !== activeId) find.close();
      if (!tabs.some(tab => tab.id === id)) return;
      activeId = id;
      renderTabs();
      syncPanels();
      const tab = activeTab();
      if (tab?.type === "web") {
        hideWebViews(tab.id);
        showWebTab(tab);
      } else {
        hideWebViews(null);
      }
    }

    function toggle(force) {
      setVisible(force === undefined ? !visible : force);
    }

    function setVisible(next) {
      const target = !!next;
      if (!target) find.close();
      visible = target;
      root.hidden = !visible;
      onVisibilityChange(visible);
      if (visible) {
        applyWidth();
        if (!tabs.length) syncPanels();
        if (activeTab()?.type === "web") showWebTab(activeTab());
      } else {
        hideWebViews(null);
      }
    }

    function showStart() {
      start.hidden = tabs.length > 0;
    }

    function removePanel(tab) {
      tab.panel.remove();
    }

    function disposeTab(tab) {
      tab.closed = true;
      tab.token++;
      if (tab.type === "web") destroyWebTab(tab);
      try { tab.disposeView?.(); } catch {}
      tab.disposeView = null;
      if (tab.type === "project") {
        if (tab.detail) {
          tab.detail.closed = true;
          tab.detail.token++;
          try { tab.detail.disposeView?.(); } catch {}
          tab.detail.disposeView = null;
        }
        if (projectTab === tab) projectTab = null;
      }
    }

    function closeTab(id) {
      const index = tabs.findIndex(tab => tab.id === id);
      if (index < 0) return;
      if (id === activeId) find.close();
      const [tab] = tabs.splice(index, 1);
      disposeTab(tab);
      removePanel(tab);
      if (activeId === id) {
        const next = tabs[index] || tabs[index - 1] || null;
        activeId = next ? next.id : null;
      }
      renderTabs();
      syncPanels();
      if (activeId) activateTab(activeId);
      else if (visible) hideWebViews(null);
    }

    function addTab(tab) {
      tab.id = "rd-" + (++tabCounter);
      tab.panel = el("section", "rd-panel");
      tab.panel.dataset.tabId = tab.id;
      tab.panel.setAttribute("role", "tabpanel");
      tab.panel.hidden = true;
      tab.token = 0;
      tab.closed = false;
      tab.disposeView = null;
      panels.append(tab.panel);
      tabs.push(tab);
      setVisible(true);
      activateTab(tab.id);
      return tab;
    }

    function fileMessage(container, title, detail) {
      const message = el("div", "rd-message");
      const strong = el("strong", null, title);
      message.append(strong);
      if (detail) {
        if (detail instanceof Node) message.append(detail);
        else message.append(el("span", null, detail));
      }
      container.replaceChildren(message);
    }

    function decodeText(bytes) {
      let text;
      try {
        text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {
        throw new Error("文件不是有效的 UTF-8 文本");
      }
      if (text.includes("\0")) throw new Error("文件包含二进制内容，无法作为文本预览");
      return text.replace(/\r\n?/g, "\n");
    }

    async function renderMarkdownFile(body, tab, text) {
      const scroll = el("div", "rd-viewer-scroll");
      const article = el("div", "rd-markdown");
      scroll.append(article);
      body.append(scroll);
      const spec = themeSpec(getTheme());
      await Vditor.preview(article, text, {
        mode: spec.mode,
        lang: "zh_CN",
        icon: "ant",
        cdn: VENDOR_CDN,
        theme: {
          current: spec.contentTheme,
          path: VENDOR_CDN + "/dist/css/content-theme",
        },
        hljs: {
          enable: true,
          lineNumber: false,
          style: spec.codeTheme,
        },
        math: { engine: "KaTeX", inlineDigit: true },
        markdown: {
          ...PREVIEW_MARKDOWN_CONFIG,
          linkBase: pathToDocUrl(dirName(tab.path)),
        },
        plantuml: { renderer: window.drawings.localPlant },
        render: { media: { enable: false } },
        anchor: 0,
      });
      article.querySelectorAll(".vditor-copy").forEach(node => node.remove());
      const baseDir = dirName(tab.path);
      for (const link of article.querySelectorAll("a[href]")) {
        link.setAttribute("href", resolvePreviewUrl(link.getAttribute("href"), baseDir));
      }
      for (const image of article.querySelectorAll("img[src]")) {
        image.setAttribute("src", resolvePreviewUrl(image.getAttribute("src"), baseDir));
      }
      article.addEventListener("click", event => {
        const anchor = event.target.closest?.("a[href]");
        if (!anchor) return;
        const href = anchor.getAttribute("href");
        if (!href || href.startsWith("#")) return;
        event.preventDefault();
        event.stopPropagation();
        openHref(href, { basePath: tab.path });
      });
      tab.disposeView = () => {
        scroll.remove();
      };
    }

    function renderCodeFile(body, tab, text, language) {
      const view = el("div", "rd-code-view");
      const wrap = el("div", "rd-code-wrap");
      const lineCount = text.split("\n").length;
      const lines = el("pre", "rd-code-lines");
      lines.textContent = Array.from({ length: lineCount }, (_, index) => String(index + 1)).join("\n");
      const pre = el("pre", "rd-code-pre");
      const code = el("code", "hljs");
      const hljs = window.hljs;
      if (hljs && language && language !== "plaintext" && hljs.getLanguage(language)) {
        try {
          code.innerHTML = hljs.highlight(text, { language, ignoreIllegals: true }).value;
        } catch {
          code.textContent = text;
        }
      } else {
        code.textContent = text;
      }
      pre.append(code);
      wrap.append(lines, pre);
      view.append(wrap);
      body.append(view);
      tab.disposeView = () => {
        view.remove();
      };
    }

    function renderImageFile(body, tab, bytes) {
      const extension = extensionOf(tab.path);
      const url = URL.createObjectURL(new Blob([bytes], { type: IMAGE_TYPES[extension] || "application/octet-stream" }));
      const view = el("div", "rd-image-view");
      const image = document.createElement("img");
      image.src = url;
      image.alt = baseName(tab.path);
      view.append(image);
      body.append(view);
      tab.disposeView = () => {
        URL.revokeObjectURL(url);
        view.remove();
      };
    }

    async function renderFilePreview(tab, result, token) {
      const classification = classifyFile(tab.path);
      tab.kind = classification.kind;
      const view = el("div", "rd-fileview");
      const bar = el("div", "rd-filebar", tab.path);
      bar.title = tab.path;
      const body = el("div", "rd-viewer-body");
      view.append(bar, body);
      tab.panel.replaceChildren(view);

      if (classification.kind === "markdown") {
        const text = decodeText(result.bytes);
        await renderMarkdownFile(body, tab, text);
      } else if (classification.kind === "code") {
        const text = decodeText(result.bytes);
        renderCodeFile(body, tab, text, classification.language);
      } else if (classification.kind === "image") {
        renderImageFile(body, tab, result.bytes);
      } else if (classification.kind === "pdf" || classification.kind === "word" || classification.kind === "sheet") {
        const reader = await window.prepareReader(classification.kind, result.bytes, tab.path);
        if (token !== tab.token || tab.closed) {
          reader.dispose();
          return;
        }
        body.append(reader.tools, reader.content);
        tab.disposeView = () => reader.dispose();
      } else {
        fileMessage(body, "暂不支持预览此文件", "可以在系统中用默认程序打开；右侧浏览区只显示只读文本或支持的文件格式。");
      }
      if (token !== tab.token || tab.closed) {
        tab.disposeView?.();
        tab.disposeView = null;
        return;
      }
      renderTabs();
    }

    async function loadFileTab(tab) {
      if (tab === activeTab() || tab === activeTab()?.detail) find.close();
      const token = ++tab.token;
      try { tab.disposeView?.(); } catch {}
      tab.disposeView = null;
      const loading = el("div", "rd-loading", "正在读取 " + baseName(tab.path) + "…");
      tab.panel.replaceChildren(loading);
      try {
        const result = await api.readPreviewFile(tab.path);
        if (token !== tab.token || tab.closed) return;
        await renderFilePreview(tab, result, token);
      } catch (error) {
        if (token !== tab.token || tab.closed) return;
        const message = el("div", "rd-fileview");
        const bar = el("div", "rd-filebar", tab.path);
        const body = el("div", "rd-viewer-body");
        message.append(bar, body);
        tab.panel.replaceChildren(message);
        fileMessage(body, "无法打开文件", error?.message || String(error));
      }
    }

    function openFile(filePath, { activate = true } = {}) {
      if (!filePath) return null;
      const existing = tabs.find(tab => tab.type === "file" && samePath(tab.path, filePath));
      if (existing) {
        setVisible(true);
        if (activate) activateTab(existing.id);
        return existing;
      }
      const tab = addTab({
        type: "file",
        path: filePath,
        title: baseName(filePath),
        kind: null,
      });
      loadFileTab(tab);
      if (!activate) activateTab(activeId || tab.id);
      return tab;
    }

    function projectEmptyState(detail) {
      const message = el("div", "rd-message");
      message.append(
        el("strong", null, "从右侧选择文件"),
        el("span", null, "点击右侧项目树中的文件，将在这里以只读方式显示。")
      );
      detail.replaceChildren(message);
    }

    function projectRowIcon(entry) {
      if (entry.isDirectory) return ICON.folder;
      return classifyFile(entry.path).kind === "code" ? ICON.code : ICON.file;
    }

    function projectTreeNode(entry, depth, tab) {
      const node = el("div", "rd-tree-node");
      node.dataset.path = entry.path;
      node.dataset.dir = String(entry.isDirectory);
      node.dataset.depth = String(depth);
      const row = el("div", "rd-tree-row");
      row.style.paddingLeft = 8 + depth * 14 + "px";
      row.title = entry.path;
      row.setAttribute("role", "treeitem");
      const twisty = entry.isDirectory ? el("button", "rd-tree-twisty") : el("span", "rd-tree-twisty empty");
      if (entry.isDirectory) {
        twisty.type = "button";
        twisty.setAttribute("aria-label", "展开或折叠文件夹");
        twisty.innerHTML = ICON.chevron;
      }
      const icon = el("span", "rd-tree-icon");
      icon.innerHTML = projectRowIcon(entry);
      const label = el("span", "rd-tree-label", entry.name);
      row.append(twisty, icon, label);
      node.append(row);
      if (entry.isDirectory) {
        const children = el("div", "rd-tree-children");
        children.hidden = true;
        node.append(children);
        row.addEventListener("click", () => toggleProjectDir(tab, node));
      } else {
        row.addEventListener("click", () => openProjectFile(tab, entry.path));
      }
      return node;
    }

    function projectBody(tab) {
      return tab.projectBody || tab.panel.querySelector(".rd-project");
    }

    function updateProjectSelection(tab) {
      if (!tab.tree) return;
      for (const node of tab.tree.querySelectorAll(".rd-tree-node")) {
        if (node.dataset.dir !== "false") continue;
        node.classList.toggle("active", samePath(node.dataset.path, tab.selectedPath));
      }
    }

    function openProjectFile(tab, filePath) {
      if (!tab.detail || tab.closed) return;
      const detail = tab.detail;
      detail.closed = true;
      detail.token++;
      try { detail.disposeView?.(); } catch {}
      detail.disposeView = null;
      detail.closed = false;
      detail.path = filePath;
      detail.kind = null;
      tab.selectedPath = filePath;
      updateProjectSelection(tab);
      loadFileTab(detail);
    }

    function applyProjectFilter(tab) {
      if (!tab.tree || !tab.filterInput) return;
      const query = tab.filterInput.value.trim().toLowerCase();
      const tree = tab.tree;
      if (!query) {
        for (const node of tree.querySelectorAll(".rd-tree-node")) {
          node.classList.remove("rd-filter-hidden");
          const key = treeKey(node.dataset.path);
          const expanded = tab.treeExpanded.has(key);
          node.classList.toggle("expanded", expanded);
          const children = node.querySelector(":scope > .rd-tree-children");
          if (children) children.hidden = !expanded;
        }
        if (tab.noMatch) tab.noMatch.hidden = true;
        return;
      }
      const visit = node => {
        const label = node.querySelector(":scope > .rd-tree-row .rd-tree-label")?.textContent.toLowerCase() || "";
        const childNodes = Array.from(node.querySelectorAll(":scope > .rd-tree-children > .rd-tree-node"));
        let childMatch = false;
        for (const child of childNodes) {
          if (visit(child)) childMatch = true;
        }
        const match = label.includes(query) || childMatch;
        node.classList.toggle("rd-filter-hidden", !match);
        const children = node.querySelector(":scope > .rd-tree-children");
        if (children && childMatch) children.hidden = false;
        return match;
      };
      for (const node of tree.querySelectorAll(":scope > .rd-tree-node")) visit(node);
      const visible = tree.querySelector(".rd-tree-node:not(.rd-filter-hidden)");
      if (tab.noMatch) tab.noMatch.hidden = !!visible;
    }

    async function toggleProjectDir(tab, node) {
      if (tab.closed) return;
      const key = treeKey(node.dataset.path);
      const children = node.querySelector(":scope > .rd-tree-children");
      if (!children) return;
      const expanded = tab.treeExpanded.has(key);
      if (expanded) {
        tab.treeExpanded.delete(key);
        node.classList.remove("expanded");
        children.hidden = true;
        applyProjectFilter(tab);
        return;
      }
      tab.treeExpanded.add(key);
      node.classList.add("expanded");
      children.hidden = false;
      if (node.dataset.loaded === "true") {
        applyProjectFilter(tab);
        return;
      }
      node.dataset.loaded = "true";
      children.replaceChildren(el("div", "rd-loading", "正在读取…"));
      try {
        const entries = await api.readProjectDir(node.dataset.path);
        if (tab.closed || !node.isConnected) return;
        children.replaceChildren();
        if (!entries.length) children.append(el("div", "rd-tree-empty", "空文件夹"));
        for (const entry of entries) {
          children.append(projectTreeNode(entry, Number(node.dataset.depth) + 1, tab));
        }
        applyProjectFilter(tab);
      } catch (error) {
        node.dataset.loaded = "false";
        children.replaceChildren();
        children.append(el("div", "rd-tree-empty", error?.message || "无法读取目录"));
      }
    }

    async function loadProjectRoot(tab) {
      if (!tab.tree) return;
      const token = ++tab.treeToken;
      tab.tree.replaceChildren(el("div", "rd-loading", "正在读取项目…"));
      if (tab.noMatch) tab.noMatch.hidden = true;
      try {
        const entries = await api.readProjectDir(tab.root);
        if (token !== tab.treeToken || tab.closed) return;
        tab.tree.replaceChildren();
        if (!entries.length) {
          tab.tree.append(el("div", "rd-tree-empty", "项目为空"));
        } else {
          tab.tree.append(el("div", "rd-tree-all", "全部文件"));
          for (const entry of entries) tab.tree.append(projectTreeNode(entry, 0, tab));
        }
        applyProjectFilter(tab);
        updateProjectSelection(tab);
      } catch (error) {
        if (token !== tab.treeToken || tab.closed) return;
        tab.tree.replaceChildren(el("div", "rd-tree-empty", error?.message || "无法读取项目"));
      }
    }

    function initializeProjectTab(tab) {
      const body = el("div", "rd-project");
      const detail = el("div", "rd-project-detail");
      const splitter = el("div", "rd-project-splitter");
      splitter.setAttribute("role", "separator");
      splitter.setAttribute("aria-orientation", "vertical");
      splitter.title = "左右拖动调整文件树宽度";
      const treePane = el("div", "rd-project-tree-pane");
      const head = el("div", "rd-tree-head");
      const rootLabel = el("span", "rd-tree-root", tab.title);
      rootLabel.title = tab.root;
      const actions = el("div", "rd-tree-actions");
      const refresh = el("button", "rd-tree-btn");
      refresh.type = "button";
      refresh.title = "刷新项目树";
      refresh.setAttribute("aria-label", "刷新项目树");
      refresh.innerHTML = ICON.refresh;
      const collapse = el("button", "rd-tree-btn");
      collapse.type = "button";
      collapse.title = "收起文件树";
      collapse.setAttribute("aria-label", "收起文件树");
      collapse.innerHTML = ICON.collapse;
      actions.append(refresh, collapse);
      head.append(rootLabel, actions);
      const filter = el("input", "rd-tree-filter");
      filter.type = "search";
      filter.placeholder = "Filter files...";
      filter.setAttribute("aria-label", "过滤文件");
      const treeScroll = el("div", "rd-tree-scroll");
      const tree = el("div", "rd-project-tree");
      tree.setAttribute("role", "tree");
      tree.setAttribute("aria-label", "项目文件树");
      const noMatch = el("div", "rd-tree-empty", "没有匹配的文件");
      noMatch.hidden = true;
      treeScroll.append(tree, noMatch);
      treePane.append(head, filter, treeScroll);
      const reopen = el("button", "rd-tree-reopen");
      reopen.type = "button";
      reopen.title = "显示文件树";
      reopen.innerHTML = ICON.tree + "<span>文件树</span>";
      body.append(detail, splitter, treePane, reopen);
      tab.panel.replaceChildren(body);
      tab.projectBody = body;
      tab.detail = { panel: detail, path: null, token: 0, closed: false, kind: null, disposeView: null };
      tab.tree = tree;
      tab.filterInput = filter;
      tab.noMatch = noMatch;
      tab.treePane = treePane;
      tab.treeExpanded = new Set();
      tab.treeToken = 0;
      tab.rootLabel = rootLabel;
      projectEmptyState(detail);
      filter.addEventListener("input", () => applyProjectFilter(tab));
      refresh.addEventListener("click", () => {
        tab.treeExpanded.clear();
        loadProjectRoot(tab);
      });
      collapse.addEventListener("click", () => body.classList.add("tree-collapsed"));
      reopen.addEventListener("click", () => body.classList.remove("tree-collapsed"));
      splitter.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !event.isPrimary) return;
        splitter.setPointerCapture(event.pointerId);
        document.body.style.setProperty("--drag-cursor", getComputedStyle(splitter).cursor);
        document.body.classList.add("resizing");
      });
      splitter.addEventListener("pointermove", event => {
        if (!splitter.hasPointerCapture(event.pointerId)) return;
        const rect = body.getBoundingClientRect();
        const width = Math.max(170, Math.min(rect.width * 0.68, rect.right - event.clientX));
        treePane.style.width = width + "px";
      });
      splitter.addEventListener("lostpointercapture", () => document.body.classList.remove("resizing"));
      loadProjectRoot(tab);
    }

    function resetProjectTab(tab, folder) {
      if (tab === activeTab()) find.close();
      tab.root = folder;
      tab.title = baseName(folder);
      tab.path = folder;
      tab.selectedPath = null;
      tab.treeExpanded?.clear();
      tab.treeToken = (tab.treeToken || 0) + 1;
      if (tab.rootLabel) {
        tab.rootLabel.textContent = tab.title;
        tab.rootLabel.title = folder;
      }
      if (tab.filterInput) tab.filterInput.value = "";
      if (tab.detail) {
        tab.detail.closed = true;
        tab.detail.token++;
        try { tab.detail.disposeView?.(); } catch {}
        tab.detail.disposeView = null;
        tab.detail.path = null;
        tab.detail.kind = null;
        projectEmptyState(tab.detail.panel);
      }
      tab.projectBody?.classList.remove("tree-collapsed");
      loadProjectRoot(tab);
      renderTabs();
    }

    function openProject(folder) {
      if (!folder) return null;
      setVisible(true);
      if (projectTab && !projectTab.closed && tabs.includes(projectTab)) {
        resetProjectTab(projectTab, folder);
        activateTab(projectTab.id);
        return projectTab;
      }
      const tab = addTab({
        type: "project",
        root: folder,
        title: baseName(folder),
        path: folder,
        selectedPath: null,
      });
      projectTab = tab;
      initializeProjectTab(tab);
      return tab;
    }

    function openLocalTarget(localPath) {
      api.pathKind(localPath).then(info => {
        if (info && info.isDirectory) openProject(localPath);
        else openFile(localPath);
      }).catch(error => {
        openFile(localPath);
      });
    }

    async function chooseAndOpenProject() {
      try {
        const folder = await api.openProjectDialog();
        if (folder) openProject(folder);
      } catch (error) {
        showToast("打开项目失败：" + (error?.message || error), "error", 4000);
      }
    }

    function openHref(href, { basePath = null } = {}) {
      if (!href) return false;
      if (href.startsWith("#")) return false;
      if (/^https?:/i.test(href)) {
        openWeb(href);
        return true;
      }
      if (/^mailto:/i.test(href)) {
        api.openExternal(href).catch(error => showToast("无法打开链接：" + (error?.message || error), "error", 4000));
        return true;
      }
      const localPath = resolveLocalPath(href, basePath);
      if (localPath) {
        openLocalTarget(localPath);
        return true;
      }
      showToast("无法解析链接：" + href, "error", 4000);
      return false;
    }

    async function chooseAndOpenFile() {
      try {
        const filePath = await api.openFileDialog();
        if (filePath) openFile(filePath);
      } catch (error) {
        showToast("打开文件失败：" + (error?.message || error), "error", 4000);
      }
    }

    function updateHighlightTheme() {
      if (!hljsThemeLink) {
        hljsThemeLink = document.createElement("link");
        hljsThemeLink.rel = "stylesheet";
        hljsThemeLink.id = "rd-hljs-theme";
        document.head.append(hljsThemeLink);
      }
      const file = getTheme() === "dark" ? "atom-one-dark.min.css" : "github.min.css";
      const href = VENDOR_CDN + "/dist/js/highlight.js/styles/" + file;
      if (hljsThemeLink.getAttribute("href") !== href) hljsThemeLink.setAttribute("href", href);
    }

    async function refreshTheme() {
      updateHighlightTheme();
      for (const tab of tabs) {
        if (tab.type === "file" && tab.kind === "markdown" && !tab.closed) {
          loadFileTab(tab);
        } else if (tab.type === "project" && tab.detail?.kind === "markdown" && tab.detail.path && !tab.closed) {
          loadFileTab(tab.detail);
        }
      }
    }

    function clearWebError(tab) {
      tab.errorText = "";
      if (tab.webError) tab.webError.hidden = true;
      if (tab.errorMessage) tab.errorMessage.textContent = "";
    }

    function setWebError(tab, message) {
      if (tab.navigateTarget) {
        tab.url = tab.navigateTarget;
        tab.navigateTarget = "";
      }
      tab.errorText = message || "网页加载失败";
      tab.loading = false;
      if (tab.webError) tab.webError.hidden = false;
      if (tab.errorMessage) tab.errorMessage.textContent = tab.errorText;
      api.rightBrowser.hide(tab.id).catch(() => {});
      updateWebControls(tab);
      renderTabs();
      if (tab.id === activeId) showWebTab(tab);
    }

    function updateWebControls(tab) {
      if (tab.back) tab.back.disabled = !tab.canGoBack;
      if (tab.forward) tab.forward.disabled = !tab.canGoForward;
      if (tab.reload) {
        tab.reload.title = tab.loading ? "停止加载" : "刷新";
        tab.reload.setAttribute("aria-label", tab.loading ? "停止加载" : "刷新");
        tab.reload.innerHTML = tab.loading ? ICON.stop : ICON.refresh;
      }
      if (tab.external) tab.external.disabled = !tab.url;
      if (tab.address && document.activeElement !== tab.address) {
        tab.address.value = tab.url && tab.url !== "about:blank" ? tab.url : "";
      }
      if (tab.webStart) tab.webStart.hidden = !!tab.url || !!tab.errorText;
      if (tab.webError) tab.webError.hidden = !tab.errorText;
      if (tab.errorMessage) tab.errorMessage.textContent = tab.errorText || "";
    }

    function applyBrowserState(tab, state) {
      if (!tab || tab.type !== "web" || !state) return;
      const oldTitle = tab.title;
      const oldLoading = tab.loading;
      tab.canGoBack = !!state.canGoBack;
      tab.canGoForward = !!state.canGoForward;
      tab.loading = !!state.loading;
      if (typeof state.url === "string") {
        const incoming = state.url === "about:blank" ? "" : state.url;
        if (tab.navigateTarget) {
          if (incoming && incoming === tab.navigateTarget) {
            tab.url = incoming;
            tab.navigateTarget = "";
          } else if (incoming && !state.loading) {
            tab.url = incoming;
            tab.navigateTarget = "";
          }
        } else {
          tab.url = incoming;
        }
      }
      const incomingTitle = typeof state.title === "string" ? state.title.trim() : "";
      if (incomingTitle && incomingTitle !== "about:blank") tab.title = incomingTitle;
      else if (!tab.url) tab.title = "新标签页";
      if (state.favicon) tab.favicon = state.favicon;
      if (tab.errorText && state.loading) clearWebError(tab);
      updateWebControls(tab);
      if (oldTitle !== tab.title || oldLoading !== tab.loading) renderTabs();
      if (tab.id === activeId && visible) {
        if (tab.errorText) api.rightBrowser.hide(tab.id).catch(() => {});
        else showWebTab(tab);
      }
    }

    function handleBrowserEvent(event) {
      if (!event || !event.tabId) return;
      const tab = tabs.find(item => item.type === "web" && item.id === event.tabId);
      if (!tab || tab.closed) return;
      if (tab.id === activeId && find.handle(event)) return;
      if (event.type === "state") applyBrowserState(tab, event.state);
      else if (event.type === "error") setWebError(tab, event.message);
      else if (event.type === "new-window") {
        openWeb(event.url || "about:blank", { reuse: false, focus: event.url === "about:blank" });
      }
    }

    function showWebTab(tab) {
      if (!tab || tab.type !== "web") return;
      if (!visible || webSuspendCount > 0 || tab.panel.hidden || tab.id !== activeId || !tab.webSurface || !tab.webReady || tab.errorText || !tab.url) {
        if (tab.id) api.rightBrowser.hide(tab.id).catch(() => {});
        return;
      }
      const rect = tab.webSurface.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) {
        api.rightBrowser.hide(tab.id).catch(() => {});
        return;
      }
      api.rightBrowser.show(tab.id, { x: rect.left, y: rect.top, width: rect.width, height: rect.height }).catch(() => {});
    }

    function hideWebViews(exceptId = null) {
      for (const tab of tabs) {
        if (tab.type === "web" && tab.id !== exceptId) api.rightBrowser.hide(tab.id).catch(() => {});
      }
    }

    function destroyWebTab(tab) {
      try { tab.webResizeObserver?.disconnect(); } catch {}
      tab.webResizeObserver = null;
      if (api.rightBrowser) api.rightBrowser.close(tab.id).catch(() => {});
    }

    function focusWebAddress(tab) {
      if (!tab?.address) return;
      tab.address.focus();
      tab.address.select();
    }

    function navigateWebTo(tab, raw) {
      if (tab === activeTab()) find.close();
      const url = normalizeBrowserInput(raw);
      clearWebError(tab);
      tab.url = url === "about:blank" ? "" : url;
      tab.navigateTarget = url === "about:blank" ? "" : url;
      tab.loading = url !== "about:blank";
      updateWebControls(tab);
      if (tab.id === activeId && visible) showWebTab(tab);
      api.rightBrowser.navigate(tab.id, url).catch(error => {
        setWebError(tab, error?.message || "无法打开网页");
      });
    }

    function navigateWebAddress(tab) {
      const value = tab.address?.value;
      tab.address?.blur();
      navigateWebTo(tab, value);
    }

    function createEmbeddedStart(tab) {
      const clone = start.cloneNode(true);
      clone.removeAttribute("id");
      clone.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
      clone.classList.add("rd-web-start");
      clone.hidden = true;
      syncStartCards(clone);
      for (const card of clone.querySelectorAll("[data-rd-action]")) {
        card.addEventListener("click", event => {
          event.preventDefault();
          const action = card.dataset.rdAction;
          if (action === "browser") focusWebAddress(tab);
          else onStartAction(action);
        });
      }
      return clone;
    }

    window.addEventListener("draw-open", suspendWebViews);
    window.addEventListener("draw-closed", resumeWebViews);

    function suspendWebViews() {
      webSuspendCount++;
      hideWebViews(null);
    }

    function resumeWebViews() {
      if (webSuspendCount > 0) webSuspendCount--;
      if (webSuspendCount === 0) {
        const tab = activeTab();
        if (visible && tab?.type === "web") showWebTab(tab);
      }
    }

    function initializeWebTab(tab, targetUrl) {
      const web = el("div", "rd-web");
      const toolbar = el("div", "rd-web-toolbar");
      const button = (title, icon) => {
        const item = el("button", "rd-web-btn");
        item.type = "button";
        item.title = title;
        item.setAttribute("aria-label", title);
        item.innerHTML = icon;
        return item;
      };
      const back = button("后退", ICON.back);
      const forward = button("前进", ICON.forward);
      const reload = button("刷新", ICON.refresh);
      const external = button("在系统浏览器中打开", ICON.external);
      const address = el("input", "rd-web-address");
      address.type = "text";
      address.placeholder = "输入网址或搜索";
      address.spellcheck = false;
      address.autocomplete = "off";
      address.setAttribute("aria-label", "网页地址");
      toolbar.append(back, forward, reload, address, external);
      const surface = el("div", "rd-web-surface");
      const errorBox = el("div", "rd-web-error");
      errorBox.hidden = true;
      const errorTitle = el("strong", null, "无法加载网页");
      const errorMessage = el("span", "rd-web-error-detail");
      const errorHint = el("span", "rd-web-error-hint", "请检查网址、网络连接或代理设置。");
      const retry = el("button", "rd-web-retry", "重试");
      retry.type = "button";
      errorBox.append(errorTitle, errorMessage, errorHint, retry);
      const webStart = createEmbeddedStart(tab);
      surface.append(webStart, errorBox);
      web.append(toolbar, surface);
      tab.panel.replaceChildren(web);
      tab.webSurface = surface;
      tab.address = address;
      tab.back = back;
      tab.forward = forward;
      tab.reload = reload;
      tab.external = external;
      tab.webError = errorBox;
      tab.errorMessage = errorMessage;
      tab.webStart = webStart;
      tab.webReady = false;
      if (targetUrl && targetUrl !== "about:blank") address.value = targetUrl;
      back.disabled = true;
      forward.disabled = true;
      external.disabled = !tab.url;
      updateWebControls(tab);
      back.addEventListener("click", () => api.rightBrowser.action(tab.id, "back").catch(() => {}));
      forward.addEventListener("click", () => api.rightBrowser.action(tab.id, "forward").catch(() => {}));
      reload.addEventListener("click", () => {
        if (tab.loading) {
          api.rightBrowser.action(tab.id, "stop").catch(() => {});
          return;
        }
        clearWebError(tab);
        if (tab.id === activeId && visible) showWebTab(tab);
        api.rightBrowser.action(tab.id, "reload").catch(() => {});
      });
      external.addEventListener("click", () => {
        if (tab.url) api.openExternal(tab.url).catch(() => {});
      });
      address.addEventListener("focus", () => address.select());
      address.addEventListener("keydown", event => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        navigateWebAddress(tab);
      });
      retry.addEventListener("click", () => {
        navigateWebTo(tab, address.value || tab.url || "about:blank");
      });
      tab.webResizeObserver = new ResizeObserver(() => {
        if (tab.id === activeId && visible) showWebTab(tab);
      });
      tab.webResizeObserver.observe(surface);
      api.rightBrowser.create(tab.id, targetUrl).then(result => {
        if (tab.closed) {
          api.rightBrowser.close(tab.id).catch(() => {});
          return;
        }
        tab.webReady = true;
        if (result?.state) applyBrowserState(tab, result.state);
        updateWebControls(tab);
        if (tab.id === activeId && visible) showWebTab(tab);
      }).catch(error => {
        if (tab.closed) return;
        setWebError(tab, "无法创建网页视图：" + (error?.message || error));
      });
    }

    function openWeb(url = "about:blank", { reuse = true, focus = false } = {}) {
      const target = !url || url === "about:blank" ? "about:blank" : (/^https?:\/\//i.test(url) ? url : normalizeBrowserInput(url));
      if (reuse && target !== "about:blank") {
        const existing = tabs.find(tab => tab.type === "web" && tab.url === target);
        if (existing) {
          setVisible(true);
          activateTab(existing.id);
          if (focus) focusWebAddress(existing);
          return existing;
        }
      }
      const tab = addTab({
        type: "web",
        url: target === "about:blank" ? "" : target,
        title: "新标签页",
        loading: false,
        canGoBack: false,
        canGoForward: false,
        errorText: "",
        webReady: false,
      });
      initializeWebTab(tab, target);
      if (focus) window.requestAnimationFrame(() => focusWebAddress(tab));
      return tab;
    }

    function onStartAction(action) {
      if (action === "file") chooseAndOpenFile();
      else if (action === "project" && FEATURES.project) chooseAndOpenProject();
      else if (action === "browser" && FEATURES.web) openWeb("about:blank", { reuse: false, focus: true });
    }

    for (const card of start.querySelectorAll("[data-rd-action]")) {
      card.addEventListener("click", () => onStartAction(card.dataset.rdAction));
    }
    addButton.addEventListener("click", () => onStartAction("browser"));
    start.addEventListener("contextmenu", event => {
      if (event.target.closest("button")) return;
      event.preventDefault();
    });

    applyWidth();
    updateHighlightTheme();
    updateFeatureUi();
    syncPanels();
    browserEventOff = api.onRightBrowserEvent ? api.onRightBrowserEvent(handleBrowserEvent) : null;

    const resizeHandler = () => refreshLayout();
    window.addEventListener("resize", resizeHandler);

    grip.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary) return;
      grip.setPointerCapture(event.pointerId);
      document.body.style.setProperty("--drag-cursor", getComputedStyle(grip).cursor);
      document.body.classList.add("resizing");
    });
    function resizeToPointer(event) {
      if (!grip.hasPointerCapture(event.pointerId)) return;
      applyWidth(root.getBoundingClientRect().right - event.clientX);
    }
    grip.addEventListener("pointermove", resizeToPointer);
    grip.addEventListener("pointerup", resizeToPointer);
    grip.addEventListener("lostpointercapture", () => {
      document.body.classList.remove("resizing");
      persistWidth();
    });
    grip.addEventListener("dblclick", () => {
      localStorage.removeItem(WIDTH_KEY);
      applyWidth(DEFAULT_WIDTH);
    });

    const originalDispose = () => {
      disposed = true;
      find.destroy();
      browserEventOff?.();
      browserEventOff = null;
      window.removeEventListener("resize", resizeHandler);
      for (const tab of tabs.slice()) {
        disposeTab(tab);
        removePanel(tab);
      }
      tabs.length = 0;
      activeId = null;
      hideWebViews(null);
    };

    return {
      toggle,
      setVisible,
      find,
      isVisible: () => visible,
      openFile,
      openHref,
      refreshTheme,
      closeTab,
      showStart,
      openWeb,
      openProject,
      getActiveTab: () => {
        const tab = activeTab();
        return tab ? { id: tab.id, type: tab.type, title: tab.title, path: tab.path || null, url: tab.url || null } : null;
      },
      getTabs: () => tabs.map(tab => ({ id: tab.id, type: tab.type, title: tab.title, path: tab.path || null, url: tab.url || null })),
      getDisposed: () => disposed,
      destroy: originalDispose,
      suspendWebViews,
      resumeWebViews,
      __classifyFile: classifyFile,
      __normalizeAddress: normalizeBrowserInput,
    };
  }

  window.createRightDock = createRightDock;
})();
