"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const api = window.api;
  const APP_ORIGIN = location.origin && location.origin !== "null" ? location.origin : "app://local";
  const VENDOR_CDN = APP_ORIGIN + "/vendor/vditor";

  const DEFAULT_SETTINGS = {
    theme: "light",
    fontSize: 16,
    editorWidth: 820,
    autoSave: false,
    focusMode: false,
    typewriterMode: false,
  };
  const BODY_WIDTH_DEFAULT = DEFAULT_SETTINGS.editorWidth;
  const BODY_WIDTH_MIN = 480;
  const BODY_WIDTH_MAX = 4000;
  const BODY_WIDTH_MARGIN = 24;

  const MARKDOWN_CONFIG = {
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
    chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    folder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    file: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8"/><path d="M8 17h6"/></svg>',
    image: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>',
    math: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 5H6l6 7-6 7h12"/></svg>',
    mermaid: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="6" height="4" rx="1"/><rect x="15" y="14" width="6" height="4" rx="1"/><path d="M9 6h4v10h2"/></svg>',
    table: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M3 15h18"/><path d="M9 4v16"/></svg>',
    tableOps: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><circle cx="8" cy="14.5" r=".9" fill="currentColor" stroke="none"/><circle cx="12" cy="14.5" r=".9" fill="currentColor" stroke="none"/><circle cx="16" cy="14.5" r=".9" fill="currentColor" stroke="none"/></svg>',
  };

  const els = {
    sidebar: $("#sidebar"),
    sidebarToggle: $("#sidebar-toggle"),
    docTitle: $("#doc-title"),
    docFolder: $("#doc-folder"),
    dirtyDot: $("#dirty-dot"),
    btnOpen: $("#btn-open"),
    btnSave: $("#btn-save"),
    btnExport: $("#btn-export"),
    exportMenu: $("#export-menu"),
    modeSwitch: $("#mode-switch"),
    btnFocus: $("#btn-focus"),
    btnTypewriter: $("#btn-typewriter"),
    btnRightDock: $("#btn-rightdock"),
    btnTheme: $("#btn-theme"),
    btnSettings: $("#btn-settings"),
    tabFiles: $("#tab-files"),
    tabOutline: $("#tab-outline"),
    filesPanel: $("#files-panel"),
    outlinePanel: $("#outline-panel"),
    emptyFolder: $("#empty-folder"),
    folderView: $("#folder-view"),
    btnChooseFolder: $("#btn-choose-folder"),
    btnRefreshTree: $("#btn-refresh-tree"),
    fileTree: $("#file-tree"),
    recentList: $("#recent-list"),
    btnClearRecent: $("#btn-clear-recent"),
    outlineList: $("#outline-list"),
    workspace: $("#workspace"),
    editorHost: $("#editor-host"),
    editor: $("#editor"),
    editorWidthControls: $("#editor-width-controls"),
    editorWidthLeft: $("#editor-width-left"),
    editorWidthRight: $("#editor-width-right"),
    findbar: $("#findbar"),
    findInput: $("#find-input"),
    findCount: $("#find-count"),
    findPrev: $("#find-prev"),
    findNext: $("#find-next"),
    findCase: $("#find-case"),
    findRegex: $("#find-regex"),
    findExpand: $("#find-expand"),
    findClose: $("#find-close"),
    replaceRow: $("#replace-row"),
    replaceInput: $("#replace-input"),
    replaceOne: $("#replace-one"),
    replaceAll: $("#replace-all"),
    statusDoc: $("#status-doc"),
    statusPosition: $("#status-position"),
    statusCount: $("#status-count"),
    statusSave: $("#status-save"),
    settingsModal: $("#settings-modal"),
    settingsCloseX: $("#settings-close-x"),
    settingsDone: $("#settings-done"),
    settingsReset: $("#settings-reset"),
    themeChoices: $("#theme-choices"),
    setFontSize: $("#set-font-size"),
    outFontSize: $("#out-font-size"),
    setEditorWidth: $("#set-editor-width"),
    outEditorWidth: $("#out-editor-width"),
    setAutosave: $("#set-autosave"),
    setFocus: $("#set-focus"),
    setTypewriter: $("#set-typewriter"),
    modalRoot: $("#modal-root"),
    toastRoot: $("#toast-root"),
    contextMenu: $("#context-menu"),
  };

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    recentFiles: [],
    initialInfo: null,
    version: "",
    get rootFolder() { return roots[0]?.path || null; },
    currentFilePath: null,
    untitledName: "未命名.md",
    savedContent: "",
    currentEol: "\n",
    currentBom: false,
    dirty: false,
    mode: "ir",
    sidebarVisible: true,
    sidebarTab: "files",
    headings: [],
    findOpen: false,
    find: {
      query: "",
      matches: [],
      current: -1,
      error: false,
      rootType: null,
      caseSensitive: false,
      regex: false,
    },
    suppressDepth: 0,
    dirtyGraceUntil: 0,
    saving: false,
    busyExport: false,
    readOnly: false,
    isPrimaryWindow: false,
  };

  let editor = null;
  let editorReady = false;
  let syncTimer = null;
  let outlineTimer = null;
  let findRefreshTimer = null;
  let focusTimer = null;
  let editorWidthDrag = null;
  let editorWidthObserver = null;
  let toastCounter = 0;
  let activeDialog = null;
  let contextMenuDismiss = null;
  let rightDock = null;
  const roots = [];

  const WELCOME_MARKDOWN = `# 欢迎使用 App Typora

这是一个免费、离线的 Markdown 编辑器，核心体验参考 Typora：**即时渲染**、专注写作、纯文本存储。

## 快速开始

- 直接输入 Markdown，标题和强调会即时呈现。
- 按 \`Ctrl+S\` 保存；图片可通过工具栏的图片按钮插入，并复制到文档旁的 \`assets/\` 目录。
- 在左侧「文件」中添加工作区，在「大纲」中快速跳转标题。
- 视图菜单可以切换 **即时渲染 / 源代码 / 分屏预览**，以及聚焦模式（F8）和打字机模式（F9）。
- 点击「导出」可生成保留公式和图表的 HTML 或 PDF。

> 提示：在即时渲染模式下，按住 **Ctrl 单击链接** 可以在右侧浏览区打开本地文件，或用系统浏览器打开网页。

## 代码块

\`\`\`js
function greet(name) {
  return "Hello, " + name + "!";
}
\`\`\`

## 表格

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 即时渲染 | 已支持 | 类似 Typora 的写作体验 |
| 公式 | 已支持 | KaTeX |
| 流程图 | 已支持 | Mermaid |
| 导出 | 已支持 | HTML / PDF |

## 数学公式

行内公式：$E = mc^2$。

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

## Mermaid 流程图

\`\`\`mermaid
graph TD
  A[开始写作] --> B{需要图表?}
  B -->|是| C[插入 Mermaid 代码块]
  B -->|否| D[专注文字]
  C --> E[导出 PDF / HTML]
  D --> E
\`\`\`

## 任务清单

- [x] 免费、离线使用
- [x] 打开文件和文件夹
- [x] 大纲、查找与替换
- [ ] 写下你的下一篇文档

祝你写作愉快。
`;

  /* ---------------------------------------------------------------- */
  /* Basic helpers                                                    */
  /* ---------------------------------------------------------------- */

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function debounceTimer(timer, fn, delay) {
    return setTimeout(fn, delay);
  }

  function showToast(message, type = "info", duration = 2600) {
    const node = document.createElement("div");
    node.className = "toast" + (type === "error" ? " error" : type === "success" ? " success" : "");
    node.textContent = message;
    node.dataset.toastId = String(++toastCounter);
    els.toastRoot.appendChild(node);
    window.setTimeout(() => {
      node.style.opacity = "0";
      node.style.transform = "translateY(4px)";
      node.style.transition = "opacity .16s ease, transform .16s ease";
      window.setTimeout(() => node.remove(), 220);
    }, duration);
  }

  function baseName(filePath) {
    const value = String(filePath || "");
    const parts = value.split(/[\\/]/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : value;
  }

  function dirName(filePath) {
    const value = String(filePath || "");
    const index = Math.max(value.lastIndexOf("\\"), value.lastIndexOf("/"));
    return index > 0 ? value.slice(0, index) : "";
  }

  function joinFsPath(root, child) {
    if (!root) return child;
    const separator = root.includes("\\") && !root.includes("/") ? "\\" : "\\";
    return String(root).replace(/[\\/]+$/, "") + separator + String(child).replace(/^[\\/]+/, "");
  }

  function normalizeCompare(filePath) {
    return String(filePath || "").replace(/\//g, "\\").replace(/\\+$/g, "").toLowerCase();
  }

  function isSamePath(a, b) {
    return !!a && !!b && normalizeCompare(a) === normalizeCompare(b);
  }

  function isPathInside(parent, child) {
    if (!parent || !child) return false;
    const p = normalizeCompare(parent);
    const c = normalizeCompare(child);
    return c === p || c.startsWith(p + "\\");
  }

  const formats = window.formats;
  const plain = $("#plain-text");
  const viewer = $("#reader");
  let activeKind = "markdown";
  let preview = null;
  let opening = 0;
  let tableToolbarContext = null;
  let tableToolbarRaf = 0;
  let tableLayoutRecords = [];
  let tableLayoutMatches = [];
  let tableColumnDrag = null;

  const editorModes = ["ir", "source", "split"];
  const isTxt = (file = state.currentFilePath) => formats.extension(file) === "txt";
  const modeKey = file => "txt-mode:" + normalizeCompare(file);
  let txtSnapshot = null;

  function currentValue() {
    if (activeKind === "text") return plain.value;
    if (preview) return "";
    const value = editor.getValue();
    // Vditor normalizes Markdown. Keep the original bytes' text until the user edits.
    return txtSnapshot && value === txtSnapshot.rendered ? txtSnapshot.source : value;
  }

  function displayTxt(source, mode = localStorage.getItem(modeKey(state.currentFilePath))) {
    if (mode === "plain") {
      mode = "source";
      localStorage.setItem(modeKey(state.currentFilePath), mode);
    }
    if (!editorModes.includes(mode)) mode = "ir";
    closeFindBar({ focusEditor: false });
    clearTimeout(syncTimer);
    state.dirtyGraceUntil = 0;
    showDocument("markdown");
    changeVditorMode(mode);
    editor.setValue(source, false);
    txtSnapshot = { source, rendered: editor.getValue() };
    updateWordCount(source);
    scheduleOutline(source);
    updateModeUI();
    setDirty(source !== state.savedContent);
    applyReadOnlyMode();
    applyEditorWidth();
    focusEditor();
  }

  function showDocument(kind, reader = null) {
    preview?.dispose();
    preview = reader;
    reader?.content.addEventListener("pagechange", () => {
      if (state.findOpen) scheduleFindRefresh();
    });
    txtSnapshot = null;
    activeKind = kind;
    const markdown = kind === "markdown";
    viewer.replaceChildren(...(reader ? [reader.tools, reader.content] : []));
    viewer.hidden = !reader;
    els.editorHost.hidden = !markdown;
    plain.hidden = kind !== "text";
    if (plain.hidden) plain.value = "";
    els.btnSave.hidden = !!reader || state.readOnly;
    els.findExpand.hidden = !!reader || state.readOnly;
    els.modeSwitch.hidden = !markdown;
    for (const el of [els.btnExport.parentElement, els.btnFocus, els.btnTypewriter]) {
      el.hidden = !markdown;
    }
    els.tabOutline.disabled = !markdown;
    hideExportMenu();
    if (!markdown) {
      setSidebarTab("files");
      clearTimeout(outlineTimer);
      state.headings = [];
      renderOutline();
      els.statusCount.textContent = "";
    }
    $("#status-format").textContent = reader ? "只读" : "UTF-8";
    updateCursorStatus();
    scheduleTableToolbarRefresh();
  }

  async function openExternally(path) {
    try {
      await api.openPath(path);
      return true;
    } catch (error) {
      showToast("系统打开失败：" + error.message, "error");
      return false;
    }
  }

  function applyReadOnlyMode() {
    if (plain) plain.readOnly = state.readOnly;
    if (!editor || !editor.vditor) return;
    if (state.readOnly) {
      editor.disabled();
      const modeMenu = editor.vditor.toolbar?.elements?.["edit-mode"];
      if (modeMenu) {
        for (const button of modeMenu.querySelectorAll("button")) {
          button.classList.remove("vditor-menu--disabled");
        }
      }
    } else {
      editor.enable();
    }
    window.drawings.syncLock();
    scheduleTableToolbarRefresh();
  }

  plain.addEventListener("input", () => {
    if (state.readOnly) return;
    setDirty(plain.value !== state.savedContent);
    updateCursorStatus();
    if (state.findOpen) scheduleFindRefresh();
  });
  plain.addEventListener("selectionchange", () => {
    if (activeKind === "text") updateCursorStatus();
  });



  function replaceExtension(filePath, newExtension) {
    const dir = dirName(filePath);
    const name = baseName(filePath);
    const index = name.lastIndexOf(".");
    const stem = index > 0 ? name.slice(0, index) : name;
    return dir ? joinFsPath(dir, stem + newExtension) : stem + newExtension;
  }

  function stemName(filePath) {
    const name = baseName(filePath || "");
    const index = name.lastIndexOf(".");
    return index > 0 ? name.slice(0, index) : name;
  }

  function docTitleName() {
    return state.currentFilePath ? stemName(state.currentFilePath) : stemName(state.untitledName);
  }

  function displayName() {
    return state.currentFilePath ? baseName(state.currentFilePath) : state.untitledName;
  }

  function pathToDocUrl(folderPath) {
    const normalized = String(folderPath || "").replace(/\\/g, "/").replace(/\/+$/, "");
    const segments = normalized.split("/").filter(Boolean);
    return "doc://local/" + segments.map((segment) => encodeURIComponent(segment)).join("/") + "/";
  }

  function docUrlToFsPath(urlString) {
    try {
      const url = new URL(urlString);
      if (url.protocol !== "doc:" || url.hostname !== "local") return null;
      const decoded = decodeURIComponent(url.pathname).replace(/^\/+/, "").replace(/\//g, "\\");
      if (!/^[a-zA-Z]:\\/.test(decoded)) return null;
      return decoded;
    } catch {
      return null;
    }
  }

  function setBaseHref(href) {
    let base = document.querySelector("base");
    if (!base) {
      base = document.createElement("base");
      document.head.prepend(base);
    }
    base.href = href;
  }

  function setBaseForCurrentDocument() {
    const folder = state.currentFilePath ? dirName(state.currentFilePath) : state.rootFolder;
    setBaseHref(folder ? pathToDocUrl(folder) : APP_ORIGIN + "/");
  }


  function isEditableRoot(node) {
    return !!node && (node.tagName === "TEXTAREA" || node.isContentEditable);
  }

  function readEditorSelection() {
    if (preview) return String(window.getSelection());
    if (activeKind === "text") return plain.value.slice(plain.selectionStart, plain.selectionEnd);
    if (!editor) return "";
    try {
      if (editor.getCurrentMode() === "sv") {
        const textarea = editor.vditor.sv.element;
        return textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
      }
      return editor.getSelection();
    } catch {
      return "";
    }
  }

  function setSuppressed(fn) {
    state.suppressDepth += 1;
    try {
      return fn();
    } finally {
      window.setTimeout(() => {
        state.suppressDepth = Math.max(0, state.suppressDepth - 1);
      }, 90);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Theme and editor settings                                        */
  /* ---------------------------------------------------------------- */

  function themeSpec(theme = state.settings.theme) {
    if (theme === "dark") {
      return { editorTheme: "dark", contentTheme: "dark", codeTheme: "atom-one-dark", mode: "dark" };
    }
    return { editorTheme: "classic", contentTheme: "light", codeTheme: "github", mode: "light" };
  }

  function updateThemeChoices() {
    $$(".theme-choice", els.themeChoices).forEach((button) => {
      button.classList.toggle("active", button.dataset.themeChoice === state.settings.theme);
    });
  }

  function applyTheme(theme, { persist = true } = {}) {
    if (!["light", "dark", "sepia"].includes(theme)) theme = "light";
    state.settings.theme = theme;
    document.documentElement.dataset.theme = theme;
    updateThemeChoices();
    const spec = themeSpec(theme);
    if (editor) {
      editor.setTheme(spec.editorTheme, spec.contentTheme, spec.codeTheme, VENDOR_CDN + "/dist/css/content-theme");
    }
    api.setNativeTheme(theme === "dark" ? "dark" : "light").catch(() => {});
    if (persist) api.updateSettings({ theme }).catch(() => {});
    rightDock?.refreshTheme();
    if (state.settings.focusMode) scheduleFocusDim();
  }

  function updateSettingsControls() {
    els.setFontSize.value = String(state.settings.fontSize);
    els.outFontSize.textContent = state.settings.fontSize + "px";
    els.setEditorWidth.value = String(state.settings.editorWidth);
    els.outEditorWidth.textContent = state.settings.editorWidth + "px";
    els.setAutosave.checked = !!state.settings.autoSave;
    els.setFocus.checked = !!state.settings.focusMode;
    els.setTypewriter.checked = !!state.settings.typewriterMode;
    els.btnFocus.setAttribute("aria-pressed", String(!!state.settings.focusMode));
    els.btnTypewriter.setAttribute("aria-pressed", String(!!state.settings.typewriterMode));
    updateThemeChoices();
  }

  function clampEditorWidth(value) {
    const width = Math.round(Number(value) || BODY_WIDTH_DEFAULT);
    return Math.min(BODY_WIDTH_MAX, Math.max(BODY_WIDTH_MIN, width));
  }

  function editorWidthSurface() {
    if (preview && activeKind === "word") {
      const root = preview.content;
      if (!root) return null;
      const style = getComputedStyle(root);
      const padLeft = parseFloat(style.paddingLeft) || 0;
      const padRight = parseFloat(style.paddingRight) || 0;
      const padTop = parseFloat(style.paddingTop) || 0;
      const padBottom = parseFloat(style.paddingBottom) || 0;
      const rect = root.getBoundingClientRect();
      return {
        uiMode: "word",
        root,
        available: Math.max(0, root.clientWidth - padLeft - padRight),
        rect,
        contentLeft: rect.left + (root.clientLeft || 0) + padLeft,
        contentTop: rect.top + (root.clientTop || 0) + padTop,
        contentHeight: Math.max(0, root.clientHeight - padTop - padBottom),
      };
    }
    if (!editorReady || !editor || activeKind !== "markdown" || preview) return null;
    const uiMode = readUiMode();
    if (uiMode !== "ir" && uiMode !== "source") return null;
    const root = uiMode === "ir" ? editor.vditor.ir?.element : editor.vditor.sv?.element;
    if (!root) return null;
    const rect = root.getBoundingClientRect();
    return {
      uiMode,
      root,
      available: root.clientWidth,
      rect,
      contentLeft: rect.left + (root.clientLeft || 0),
      contentTop: rect.top + (root.clientTop || 0),
      contentHeight: root.clientHeight,
    };
  }

  function positionEditorWidthControls(ctx, sidePadding) {
    const workspaceRect = els.workspace.getBoundingClientRect();
    const left = ctx.contentLeft - workspaceRect.left + sidePadding;
    const right = ctx.contentLeft - workspaceRect.left + ctx.available - sidePadding;
    const top = ctx.contentTop - workspaceRect.top;
    for (const [element, x] of [[els.editorWidthLeft, left], [els.editorWidthRight, right]]) {
      element.style.left = x + "px";
      element.style.top = top + "px";
      element.style.height = ctx.contentHeight + "px";
    }
  }

  function applyEditorWidth({ refit = false } = {}) {
    const desired = clampEditorWidth(state.settings.editorWidth);
    state.settings.editorWidth = desired;
    document.documentElement.style.setProperty("--editor-width", desired + "px");
    if (editor?.vditor) {
      const previewWidth = editor.vditor.options.preview.maxWidth;
      if (previewWidth !== desired) {
        editor.vditor.options.preview.maxWidth = desired;
        window.dispatchEvent(new Event("resize"));
      }
    }

    const ctx = editorWidthSurface();
    if (!ctx) {
      els.workspace.classList.remove("width-adjusted");
      els.editorWidthControls.classList.remove("dragging");
      els.editorWidthControls.hidden = true;
      return;
    }

    const maxWidth = Math.max(0, ctx.available - 2 * BODY_WIDTH_MARGIN);
    const effective = Math.min(desired, maxWidth);
    const sidePadding = Math.max(0, (ctx.available - effective) / 2);
    els.workspace.classList.add("width-adjusted");
    els.workspace.style.setProperty("--editor-side-padding", sidePadding + "px");
    els.workspace.style.setProperty("--editor-width-effective", effective + "px");
    els.editorWidthControls.hidden = false;
    positionEditorWidthControls(ctx, sidePadding);

    if (!refit) {
      window.requestAnimationFrame(() => {
        const next = editorWidthSurface();
        if (next && Math.abs(next.available - ctx.available) > 0.5) applyEditorWidth({ refit: true });
      });
    }
  }

  function applyTypography({ persist = true } = {}) {
    const fontSize = Math.min(22, Math.max(13, Math.round(Number(state.settings.fontSize) || 16)));
    state.settings.fontSize = fontSize;
    document.documentElement.style.setProperty("--editor-font-size", fontSize + "px");
    applyEditorWidth();
    updateSettingsControls();
    if (persist) api.updateSettings({ fontSize }).catch(() => {});
  }

  function clearFocusDim() {
    if (!editor) return;
    $$(".focus-dimmed", els.editor).forEach((node) => node.classList.remove("focus-dimmed"));
  }

  function getEditingRoot() {
    if (!editor) return null;
    const mode = editor.getCurrentMode();
    if (mode === "ir") return editor.vditor.ir.element;
    if (mode === "wysiwyg") return editor.vditor.wysiwyg.element;
    return null;
  }

  function applyFocusDim() {
    if (!state.settings.focusMode) {
      clearFocusDim();
      return;
    }
    const mode = editorReady && editor ? editor.getCurrentMode() : null;
    if (mode !== "ir" && mode !== "wysiwyg") {
      clearFocusDim();
      return;
    }
    const root = getEditingRoot();
    if (!root) return;
    const selection = window.getSelection();
    if (!selection || !selection.anchorNode || !root.contains(selection.anchorNode)) {
      // Keep the last dimmed block while the user is in a menu or the find bar.
      return;
    }
    let node = selection.anchorNode.nodeType === Node.ELEMENT_NODE ? selection.anchorNode : selection.anchorNode.parentElement;
    if (!node) return;
    let top = node;
    while (top.parentElement && top.parentElement !== root) top = top.parentElement;
    if (top.parentElement !== root) return;
    for (const child of Array.from(root.children)) {
      child.classList.toggle("focus-dimmed", child !== top);
    }
  }

  function scheduleFocusDim() {
    window.clearTimeout(focusTimer);
    focusTimer = window.setTimeout(applyFocusDim, 60);
  }

  function applyFocusMode(enabled, { persist = true } = {}) {
    state.settings.focusMode = !!enabled;
    document.body.classList.toggle("focus-mode", state.settings.focusMode);
    els.setFocus.checked = state.settings.focusMode;
    els.btnFocus.setAttribute("aria-pressed", String(state.settings.focusMode));
    if (state.settings.focusMode) scheduleFocusDim();
    else clearFocusDim();
    if (persist) api.updateSettings({ focusMode: state.settings.focusMode }).catch(() => {});
  }

  function applyTypewriterMode(enabled, { persist = true } = {}) {
    state.settings.typewriterMode = !!enabled;
    if (editor) editor.vditor.options.typewriterMode = state.settings.typewriterMode;
    els.setTypewriter.checked = state.settings.typewriterMode;
    els.btnTypewriter.setAttribute("aria-pressed", String(state.settings.typewriterMode));
    if (persist) api.updateSettings({ typewriterMode: state.settings.typewriterMode }).catch(() => {});
  }

  function applyAllSettings({ persist = true } = {}) {
    document.documentElement.dataset.theme = state.settings.theme;
    applyTypography({ persist: false });
    applyFocusMode(state.settings.focusMode, { persist: false });
    applyTypewriterMode(state.settings.typewriterMode, { persist: false });
    updateSettingsControls();
    if (editor) applyTheme(state.settings.theme, { persist: false });
    if (persist) api.updateSettings(state.settings).catch(() => {});
  }

  function applySharedSettings(partial) {
    if (!partial || typeof partial !== "object") return;
    const changed = new Set(Object.keys(partial).filter(key =>
      ["theme", "fontSize", "autoSave", "focusMode", "typewriterMode"].includes(key)));
    if (!changed.size) return;
    for (const key of changed) state.settings[key] = partial[key];
    if (changed.has("theme")) applyTheme(state.settings.theme, { persist: false });
    if (changed.has("fontSize")) applyTypography({ persist: false });
    if (changed.has("focusMode")) applyFocusMode(state.settings.focusMode, { persist: false });
    if (changed.has("typewriterMode")) applyTypewriterMode(state.settings.typewriterMode, { persist: false });
    updateSettingsControls();
  }

  /* ---------------------------------------------------------------- */
  /* Document title, dirty state and status                           */
  /* ---------------------------------------------------------------- */

  function refreshDocumentChrome() {
    const name = displayName();
    const shownName = name + (state.readOnly ? " [只读]" : "");
    const folder = state.currentFilePath ? dirName(state.currentFilePath) : state.rootFolder || "";
    els.docTitle.textContent = shownName;
    els.docTitle.title = (state.currentFilePath || name) + (state.readOnly ? " [只读]" : "");
    els.docFolder.textContent = folder;
    els.docFolder.title = folder;
    els.statusDoc.textContent = shownName;
    els.statusDoc.title = (state.currentFilePath || name) + (state.readOnly ? " [只读]" : "");
    els.dirtyDot.hidden = !state.dirty;
    document.title = (state.dirty ? "● " : "") + shownName + " - App Typora";
    if (state.dirty) {
      els.statusSave.textContent = "未保存的更改";
      els.statusSave.classList.add("dirty");
    } else if (state.currentFilePath) {
      els.statusSave.textContent = preview ? "预览" : "已保存";
      els.statusSave.classList.remove("dirty");
    } else {
      els.statusSave.textContent = "新文档";
      els.statusSave.classList.remove("dirty");
    }
    if (api && api.updateState) api.updateState(state.dirty, state.currentFilePath);
  }

  function setDirty(value) {
    if (state.dirty === value) {
      refreshDocumentChrome();
      return;
    }
    state.dirty = value;
    refreshDocumentChrome();
  }

  function setCurrentFilePath(filePath) {
    state.currentFilePath = filePath || null;
    refreshDocumentChrome();
  }

  function countText(markdown) {
    const text = String(markdown || "");
    const plain = text
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`[^`]*`/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]*>/g, " ");
    const cjk = (plain.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
    const latinText = plain.replace(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g, " ");
    const latin = (latinText.match(/[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*/g) || []).length;
    return {
      words: cjk + latin,
      chars: Array.from(text).length,
      lines: text ? text.split(/\r?\n/).length : 1,
    };
  }

  function updateWordCount(markdown) {
    if (activeKind !== "markdown") return;
    const result = countText(markdown);
    els.statusCount.textContent = `字数 ${result.words} · 字符 ${result.chars}`;
  }

  function updateCursorStatus() {
    if (!editorReady) return;
    if (preview) {
      els.statusPosition.textContent = formats.extension(state.currentFilePath).toUpperCase();
      return;
    }
    if (activeKind === "text") {
      els.statusPosition.textContent = "纯文本 · 第 " + plain.value.slice(0, plain.selectionStart).split("\n").length + " 行";
      els.statusCount.textContent = "字符 " + plain.value.length;
      return;
    }
    if (!editor) return;
    if (editor.getCurrentMode() === "sv") {
      const textarea = editor.vditor.sv.element;
      const line = textarea.value.slice(0, textarea.selectionStart).split("\n").length;
      els.statusPosition.textContent = `第 ${line} 行`;
    } else {
      els.statusPosition.textContent = editor.getCurrentMode() === "wysiwyg" ? "所见即所得" : "即时渲染";
    }
  }

  let composingIR = false;

  function bindIRComposition() {
    const root = editor.vditor.ir.element;
    root.addEventListener("compositionstart", () => {
      composingIR = true;
      window.clearTimeout(syncTimer);
    });
    const finish = () => {
      if (!composingIR) return;
      composingIR = false;
      scheduleEditorSync();
    };
    root.addEventListener("compositionend", finish);
    root.addEventListener("blur", finish);

    // Vditor sets composingLock from each keydown. A Process key with a missing
    // composing flag can unlock DOM rendering while Chromium still owns the range.
    const guard = event => {
      if (!root.contains(event.target)) return;
      if (composingIR || event.isComposing || event.keyCode === 229 || event.key === "Process") {
        event.stopPropagation(); // Keep the native IME default action.
      }
    };
    els.editor.addEventListener("keydown", guard, true);
    els.editor.addEventListener("keyup", guard, true);
  }

  function scheduleEditorSync(delay = 160) {
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(syncEditorState, delay);
  }

  function syncEditorState() {
    if (composingIR) return;
    if (activeKind !== "markdown") return;
    if (!editor) return;
    const markdown = currentValue();
    // Vditor/execCommand operations can update getValue() a few milliseconds after
    // the visible DOM changes. Do not let an early sync clear the dirty flag.
    if (Date.now() >= (state.dirtyGraceUntil || 0)) {
      setDirty(markdown !== state.savedContent);
    }
    updateWordCount(markdown);
    scheduleOutline(markdown);
    updateCursorStatus();
    if (state.findOpen) scheduleFindRefresh();
    scheduleTableToolbarRefresh();
    if (tableLayoutRecords.length || tableLayoutMatches.some(Boolean)) syncTableLayouts();
  }

  function markDirtyForProgrammaticEdit(graceMs = 600) {
    state.dirtyGraceUntil = Math.max(state.dirtyGraceUntil || 0, Date.now() + graceMs);
    setDirty(true);
    scheduleEditorSync(graceMs);
  }

  function onEditorInputCallback() {
    if (state.suppressDepth > 0 || state.readOnly) return;
    scheduleEditorSync(160);
    if (state.findOpen) scheduleFindRefresh();
  }

  function insertParagraphBeforeHeading(event) {
    if (event.inputType !== "insertParagraph" || composingIR || event.isComposing || state.readOnly ||
        !event.cancelable || event.defaultPrevented || editor.getCurrentMode() !== "ir") return;
    const root = editor.vditor.ir.element;
    const selection = window.getSelection();
    if (event.target !== root || !selection?.isCollapsed || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    const node = range.startContainer;
    const heading = (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)
      ?.closest("h1,h2,h3,h4,h5,h6");
    if (!heading || heading.parentElement !== root) return;
    const marker = heading.querySelector(".vditor-ir__marker--heading");
    if (!marker || !heading.textContent.slice(marker.textContent.length).trim()) return;
    const prefix = range.cloneRange();
    prefix.setStart(heading, 0);
    if (!marker.textContent.startsWith(prefix.toString())) return;

    // Splitting an IR heading at the marker would leave an orphan heading above it.
    event.preventDefault();
    const paragraph = document.createElement("p");
    paragraph.dataset.block = "0";
    paragraph.append(document.createElement("br"));
    heading.before(paragraph);
    selection.collapse(paragraph, 0);
    root.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertParagraph" }));
  }

  function inlineCodeWrapper(node) {
    const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    return element?.closest?.('.vditor-ir__node[data-type="code"]') || null;
  }

  function visibleInlineCodeText(wrapper) {
    const clone = wrapper.cloneNode(true);
    clone.querySelectorAll(".vditor-ir__marker").forEach(marker => marker.remove());
    return clone.textContent;
  }

  function visibleOffsetInWrapper(wrapper, node, offset) {
    const code = wrapper.querySelector("code");
    if (!code) return 0;
    if (code === node || code.contains(node)) {
      const before = document.createRange();
      before.setStart(code, 0);
      before.setEnd(node, offset);
      return before.toString().length;
    }
    return node.compareDocumentPosition(code) & Node.DOCUMENT_POSITION_FOLLOWING
      ? 0 : code.textContent.length;
  }

  function adjacentInlineCodeWrappers(cell, node, offset) {
    const wrappers = [];
    const isCode = candidate => candidate?.nodeType === Node.ELEMENT_NODE &&
      candidate.matches('.vditor-ir__node[data-type="code"]');
    if (node === cell) {
      if (isCode(cell.childNodes[offset - 1])) wrappers.push(cell.childNodes[offset - 1]);
      if (isCode(cell.childNodes[offset])) wrappers.push(cell.childNodes[offset]);
    } else if (node.nodeType === Node.TEXT_NODE) {
      if (offset === 0 && isCode(node.previousSibling)) wrappers.push(node.previousSibling);
      if (offset === node.data.length && isCode(node.nextSibling)) wrappers.push(node.nextSibling);
    }
    return wrappers;
  }

  // Vditor IR stores inline code as <span data-type="code"><code>…</code></span>.
  // Updating the cell with Markdown while the caret is still inside that span makes
  // the next SpinVditorIRDOM turn the broken code span into a new table row.
  // Promote the code at the paste boundary to its visible text first, so the normal
  // Markdown-aware paste below inserts the text into this cell only.
  function prepareTableCellMultilinePaste(cell, range) {
    const startWrapper = inlineCodeWrapper(range.startContainer);
    const endWrapper = inlineCodeWrapper(range.endContainer);
    const collapsed = range.collapsed || range.toString() === "";
    if (startWrapper && startWrapper === endWrapper) {
      const text = visibleInlineCodeText(startWrapper);
      const startOffset = visibleOffsetInWrapper(startWrapper, range.startContainer, range.startOffset);
      const endOffset = visibleOffsetInWrapper(startWrapper, range.endContainer, range.endOffset);
      const node = document.createTextNode(text);
      startWrapper.replaceWith(node);
      range.setStart(node, startOffset);
      range.setEnd(node, collapsed ? startOffset : endOffset);
      return true;
    }
    if (collapsed) {
      const wrapper = startWrapper || endWrapper;
      if (wrapper) {
        const offset = startWrapper
          ? visibleOffsetInWrapper(wrapper, range.startContainer, range.startOffset)
          : visibleOffsetInWrapper(wrapper, range.endContainer, range.endOffset);
        const node = document.createTextNode(visibleInlineCodeText(wrapper));
        wrapper.replaceWith(node);
        range.setStart(node, offset);
        range.collapse(true);
        return true;
      }
      const adjacent = adjacentInlineCodeWrappers(cell, range.startContainer, range.startOffset);
      for (const codeWrapper of adjacent) {
        codeWrapper.replaceWith(document.createTextNode(visibleInlineCodeText(codeWrapper)));
      }
      return adjacent.length > 0;
    }
    return false;
  }

  function pasteTableLines(event) {
    if (state.readOnly || activeKind !== "markdown" || event.defaultPrevented) return;
    const root = getEditingRoot();
    const selection = window.getSelection();
    if (!root?.isContentEditable || !root.contains(event.target) || !selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    const cellOf = node => (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest("td, th");
    const cell = cellOf(range.startContainer);
    if (!cell || !root.contains(cell) || cell !== cellOf(range.endContainer) || !cell.isContentEditable) return;
    const data = event.clipboardData;
    if (!data || data.files.length) return;
    const text = data.getData("text/plain");
    if (!/[\r\n]/.test(text)) return;

    // Block-level paste in IR splits a Markdown row. Insert inline breaks instead.
    event.preventDefault();
    event.stopPropagation();
    prepareTableCellMultilinePaste(cell, range);
    editor.updateValue(escapeHtml(text).replace(/\r\n?|\n/g, "<br>"));
  }

  function onDomInput(event) {
    if (activeKind !== "markdown") return;
    if (state.suppressDepth > 0 || state.readOnly) return;
    if (!els.editor.contains(event.target)) return;
    // Native input events are the authoritative "user edited" signal. Vditor's
    // deferred input callback is used only to refresh statistics and outline, so
    // programmatic loads and mode switches do not flash the dirty indicator.
    setDirty(true);
    scheduleEditorSync(160);
    if (state.findOpen) scheduleFindRefresh();
  }

  /* ---------------------------------------------------------------- */
  /* Table editing                                                    */
  /* ---------------------------------------------------------------- */

  function tableEditorRoot() {
    if (!editor || !editor.vditor?.ir || preview || state.readOnly ||
        activeKind !== "markdown" || isTxt() || els.editorHost.hidden) return null;
    if (editor.getCurrentMode() !== "ir") return null;
    const root = editor.vditor.ir.element;
    return root && root.isConnected ? root : null;
  }

  function tableContextFromCell(cell, root = tableEditorRoot()) {
    if (!root || !cell || cell.nodeType !== Node.ELEMENT_NODE || !root.contains(cell)) return null;
    if (cell.tagName !== "TD" && cell.tagName !== "TH") return null;
    const table = cell.closest("table");
    const row = cell.parentElement;
    if (!table || !row || !table.contains(row) || !root.contains(table)) return null;
    return { cell, table, row };
  }

  function tableContextFromSelection() {
    const root = tableEditorRoot();
    if (!root) return null;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return null;
    if (!root.contains(selection.anchorNode) && !root.contains(selection.focusNode)) return null;
    const range = selection.getRangeAt(0);
    for (const node of [range.startContainer, range.endContainer]) {
      if (!root.contains(node)) continue;
      const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      const context = tableContextFromCell(element?.closest?.("td, th"), root);
      if (context) return context;
    }
    return null;
  }

  function tableOperationsButton() {
    return editor?.vditor?.toolbar?.elements?.["app-table"]?.querySelector('button[data-type="app-table"]') || null;
  }

  function refreshTableToolbar() {
    const button = tableOperationsButton();
    if (!button) return;
    const context = tableEditorRoot() ? tableContextFromSelection() : null;
    if (!context) {
      tableToolbarContext = null;
      button.classList.add("vditor-menu--disabled");
      button.title = "表格操作（请先将光标放在表格内）";
      button.setAttribute("aria-label", "表格操作（请先将光标放在表格内）");
      return;
    }
    tableToolbarContext = context;
    button.classList.remove("vditor-menu--disabled");
    button.title = "表格操作";
    button.setAttribute("aria-label", "表格操作");
  }

  function scheduleTableToolbarRefresh() {
    if (tableToolbarRaf) return;
    tableToolbarRaf = window.requestAnimationFrame(() => {
      tableToolbarRaf = 0;
      refreshTableToolbar();
    });
  }

  function openTableOperationsMenu(anchor) {
    const root = tableEditorRoot();
    let context = root ? tableContextFromSelection() : null;
    if (!context && root && tableToolbarContext?.cell?.isConnected && root.contains(tableToolbarContext.cell)) {
      context = tableToolbarContext;
    }
    if (!context) {
      showToast("请先将光标放在表格内", "info", 1800);
      return;
    }
    tableToolbarContext = context;
    const rect = anchor?.getBoundingClientRect?.();
    const x = rect ? rect.left : window.innerWidth / 2;
    const y = rect ? rect.bottom + 4 : 100;
    showContextMenu(x, y, tableMenuItems(context.cell));
  }

  function placeTableCaret(element, atEnd) {
    const root = tableEditorRoot();
    if (!root || !element?.isConnected) return false;
    root.focus({ preventScroll: true });
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(!atEnd);
    range.insertNode(document.createElement("wbr"));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range.cloneRange());
    return true;
  }

  function ensureTableSelection(cell) {
    const root = tableEditorRoot();
    const selection = window.getSelection();
    if (!root || !selection) return;
    const range = selection.rangeCount ? selection.getRangeAt(0) : null;
    if (range && cell.contains(range.startContainer) && cell.contains(range.endContainer)) return;
    root.focus({ preventScroll: true });
    const plain = document.createRange();
    plain.selectNodeContents(cell);
    plain.collapse(false);
    selection.removeAllRanges();
    selection.addRange(plain);
  }

  function recordTableUndoBaseline() {
    const vditor = editor?.vditor;
    if (!vditor?.undo?.addToUndoStack) return;
    vditor.undo.addToUndoStack(vditor);
  }

  function makeTableRow(cells) {
    const row = document.createElement("tr");
    for (const source of cells) {
      const cell = document.createElement("td");
      const align = source.getAttribute("align");
      if (align) cell.setAttribute("align", align);
      cell.textContent = " ";
      row.appendChild(cell);
    }
    return row;
  }

  function promoteTableHeader(table, row) {
    const thead = table.tHead || document.createElement("thead");
    if (!table.tHead) table.insertBefore(thead, table.firstChild);
    const oldHeader = thead.rows[0];
    const headerRow = document.createElement("tr");
    for (const [index, source] of Array.from(row.cells).entries()) {
      const cell = document.createElement("th");
      for (const attr of Array.from(source.attributes)) cell.setAttribute(attr.name, attr.value);
      if (!cell.hasAttribute("align") && oldHeader?.cells[index]?.hasAttribute("align")) {
        cell.setAttribute("align", oldHeader.cells[index].getAttribute("align"));
      }
      while (source.firstChild) cell.appendChild(source.firstChild);
      headerRow.appendChild(cell);
    }
    row.remove();
    thead.replaceChildren(headerRow);
    for (const body of Array.from(table.tBodies)) {
      if (!body.rows.length) body.remove();
    }
    return headerRow;
  }

  function replaceTableWithParagraph(table) {
    const paragraph = document.createElement("p");
    paragraph.setAttribute("data-block", "0");
    paragraph.appendChild(document.createTextNode("\n"));
    table.replaceWith(paragraph);
    return paragraph;
  }

  function commitTableEdit(root) {
    root.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
    scheduleTableToolbarRefresh();
  }

  function runTableAction(action, cell) {
    const root = tableEditorRoot();
    if (!root) return false;
    const context = tableContextFromCell(cell, root);
    if (!context) return false;
    const actions = new Set([
      "insert-row-above", "insert-row-below", "insert-column-left", "insert-column-right",
      "delete-row", "delete-column", "delete-table",
    ]);
    if (!actions.has(action)) return false;
    const { table, row } = context;
    const inHeader = row.parentElement?.tagName === "THEAD";
    if (action === "insert-row-above" && inHeader) return false;
    const column = Array.from(row.cells).indexOf(context.cell);
    if (column < 0) return false;

    ensureTableSelection(context.cell);
    recordTableUndoBaseline();

    let target = null;
    let atEnd = true;
    if (action === "insert-row-above") {
      const newRow = makeTableRow(Array.from(row.cells));
      row.before(newRow);
      target = newRow.cells[column];
      atEnd = false;
    } else if (action === "insert-row-below") {
      const newRow = makeTableRow(Array.from(row.cells));
      if (inHeader) {
        let body = table.tBodies[0];
        if (!body) {
          body = document.createElement("tbody");
          table.appendChild(body);
        }
        body.insertBefore(newRow, body.firstElementChild || null);
      } else {
        row.after(newRow);
      }
      target = newRow.cells[column];
      atEnd = false;
    } else if (action === "insert-column-left" || action === "insert-column-right") {
      const side = action === "insert-column-left" ? "before" : "after";
      for (const currentRow of Array.from(table.rows)) {
        const reference = currentRow.cells[column];
        if (!reference) continue;
        const newCell = document.createElement(reference.tagName === "TH" ? "th" : "td");
        const align = reference.getAttribute("align");
        if (align) newCell.setAttribute("align", align);
        newCell.textContent = " ";
        reference[side](newCell);
        if (currentRow === row) target = newCell;
      }
      atEnd = false;
    } else if (action === "delete-row") {
      if (inHeader) {
        const nextRow = table.rows[1];
        if (!nextRow) {
          target = replaceTableWithParagraph(table);
          atEnd = false;
        } else {
          const headerRow = promoteTableHeader(table, nextRow);
          target = headerRow.cells[Math.min(column, headerRow.cells.length - 1)];
          atEnd = false;
        }
      } else {
        const body = row.parentElement;
        const nextRow = row.nextElementSibling;
        const previousRow = row.previousElementSibling;
        const targetRow = previousRow || nextRow || table.tHead?.rows[0] || null;
        atEnd = !!previousRow;
        row.remove();
        if (body && body.tagName === "TBODY" && !body.rows.length) body.remove();
        target = targetRow?.cells[Math.min(column, targetRow.cells.length - 1)] || null;
      }
    } else if (action === "delete-column") {
      if (row.cells.length <= 1) {
        target = replaceTableWithParagraph(table);
        atEnd = false;
      } else {
        for (const currentRow of Array.from(table.rows)) currentRow.cells[column]?.remove();
        target = row.cells[column - 1] || row.cells[column] || null;
        atEnd = column > 0;
      }
    } else if (action === "delete-table") {
      target = replaceTableWithParagraph(table);
      atEnd = false;
    }
    if (!target || !target.isConnected) return false;
    placeTableCaret(target, atEnd);
    commitTableEdit(root);
    return true;
  }

  function tableMenuItems(cell) {
    const context = tableContextFromCell(cell);
    if (!context) return [];
    const inHeader = context.row.parentElement?.tagName === "THEAD";
    const onlyRow = context.table.rows.length === 1;
    const onlyColumn = context.row.cells.length === 1;
    const items = [
      {
        label: "在上方插入行",
        disabled: inHeader,
        title: inHeader ? "表头行上方不能再插入行" : "",
        action: () => runTableAction("insert-row-above", cell),
      },
      { label: "在下方插入行", action: () => runTableAction("insert-row-below", cell) },
      { label: "在左侧插入列", action: () => runTableAction("insert-column-left", cell) },
      { label: "在右侧插入列", action: () => runTableAction("insert-column-right", cell) },
      { separator: true },
      {
        label: "删除整行",
        title: onlyRow ? "将删除整个表格" : "",
        action: () => runTableAction("delete-row", cell),
      },
      {
        label: "删除整列",
        title: onlyColumn ? "仅剩一列，将同时删除整个表格" : "",
        action: () => runTableAction("delete-column", cell),
      },
    ];
    if (tableLayoutForTable(context.table)) {
      items.push({ label: "重置列宽", action: () => resetTableColumnWidths(context.table) });
    }
    items.push({ label: "删除表格", danger: true, action: () => runTableAction("delete-table", cell) });
    return items;
  }

  /* ---------------------------------------------------------------- */
  /* Table column widths                                              */
  /* ---------------------------------------------------------------- */

  const TABLE_LAYOUT_STORAGE_PREFIX = "appTypora.table-layouts:";
  const TABLE_LAYOUT_STYLE_ID = "app-table-layout-styles";
  const TABLE_COLUMN_HIT_WIDTH = 5;

  function tableLayoutStorageKey(filePath = state.currentFilePath) {
    if (!filePath) return "";
    return TABLE_LAYOUT_STORAGE_PREFIX + normalizeCompare(filePath);
  }

  function readTableLayouts(filePath = state.currentFilePath) {
    const key = tableLayoutStorageKey(filePath);
    if (!key) return [];
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.flatMap((record) => {
        if (!record || typeof record.header !== "string" || !Array.isArray(record.columns)) return [];
        const columns = record.columns.map(Number).filter((width) => Number.isFinite(width) && width > 0);
        if (!columns.length || columns.length !== record.columns.length) return [];
        const total = columns.reduce((sum, width) => sum + width, 0);
        if (!(total > 0)) return [];
        const normalized = { header: record.header, columns: columns.map((width) => (width / total) * 100) };
        const width = Number(record.width);
        if (Number.isFinite(width) && width > 0) normalized.width = width;
        return [normalized];
      });
    } catch {
      return [];
    }
  }

  function writeTableLayouts(filePath = state.currentFilePath, records = tableLayoutRecords) {
    const key = tableLayoutStorageKey(filePath);
    if (!key) return;
    try {
      if (records.length) localStorage.setItem(key, JSON.stringify(records));
      else localStorage.removeItem(key);
    } catch {
      // Table widths are a local view preference; storage failures must not affect editing.
    }
  }

  function moveTableLayoutStorage(fromPath, toPath) {
    if (!fromPath || !toPath || isSamePath(fromPath, toPath)) return;
    const fromKey = tableLayoutStorageKey(fromPath);
    const toKey = tableLayoutStorageKey(toPath);
    if (!fromKey || !toKey) return;
    try {
      const raw = localStorage.getItem(fromKey);
      if (raw) {
        localStorage.setItem(toKey, raw);
        localStorage.removeItem(fromKey);
      }
    } catch {
      // Ignore local view-preference storage failures.
    }
  }

  function topLevelEditorTables(root = editor?.vditor?.ir?.element) {
    if (!root) return [];
    return Array.from(root.children).filter((node) => node.tagName === "TABLE");
  }

  function tableColumnCount(table) {
    return table?.rows?.[0]?.cells?.length || 0;
  }

  function tableHeaderSignature(table) {
    const cells = table?.tHead?.rows?.[0]?.cells || table?.rows?.[0]?.cells || [];
    return Array.from(cells).map((cell) => (cell.textContent || "").replace(/\s+/g, " ").trim()).join("\u001f");
  }

  function matchTableLayoutRecords(tables, records) {
    const matches = new Array(tables.length).fill(null);
    const used = new Set();
    tables.forEach((table, index) => {
      const header = tableHeaderSignature(table);
      const columnCount = tableColumnCount(table);
      const recordIndex = records.findIndex((record, candidate) =>
        !used.has(candidate) && record.header === header && record.columns.length === columnCount);
      if (recordIndex >= 0) {
        used.add(recordIndex);
        matches[index] = records[recordIndex];
      }
    });
    tables.forEach((table, index) => {
      if (matches[index]) return;
      const record = records[index];
      if (!record || used.has(index) || record.columns.length !== tableColumnCount(table)) return;
      used.add(index);
      matches[index] = record;
    });
    return matches;
  }

  function renderTableLayoutCss() {
    let style = document.getElementById(TABLE_LAYOUT_STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = TABLE_LAYOUT_STYLE_ID;
      document.head.appendChild(style);
    }
    const rules = [];
    tableLayoutMatches.forEach((record, index) => {
      if (!record || !Array.isArray(record.columns) || !record.columns.length) return;
      const tableNumber = index + 1;
      const irTable = `#editor .vditor-ir .vditor-reset > table:nth-of-type(${tableNumber})`;
      const previewTable = `#editor .vditor-preview .vditor-reset > table:nth-of-type(${tableNumber})`;
      rules.push(`${irTable}, ${previewTable} { table-layout: fixed !important; display: block !important; width: 100% !important; }`);
      const grownEm = Number.isFinite(record.width) && record.width > 0 ? record.width : 0;
      record.columns.forEach((width, columnIndex) => {
        if (!Number.isFinite(width) || width <= 0) return;
        const columnNumber = columnIndex + 1;
        let declarations = `width: ${width.toFixed(3)}% !important;`;
        if (grownEm > 0) declarations += ` min-width: ${((width / 100) * grownEm).toFixed(3)}em !important;`;
        rules.push(
          `${irTable} th:nth-child(${columnNumber}), ${irTable} td:nth-child(${columnNumber}), ` +
          `${previewTable} th:nth-child(${columnNumber}), ${previewTable} td:nth-child(${columnNumber}) ` +
          `{ ${declarations} }`
        );
      });
    });
    const css = rules.join("\n");
    if (style.textContent !== css) style.textContent = css;
  }

  function syncTableLayouts({ persist = false } = {}) {
    if (!editor || activeKind !== "markdown" || isTxt()) {
      if (!editor || activeKind !== "markdown") tableLayoutRecords = [];
      tableLayoutMatches = [];
      renderTableLayoutCss();
      return [];
    }
    // Source/split views share the stored layout but do not own the editable
    // IR table DOM, so only reconcile (and prune) while instant rendering is active.
    if (editor.getCurrentMode() !== "ir") {
      renderTableLayoutCss();
      return tableLayoutMatches;
    }
    const root = editor.vditor?.ir?.element;
    if (!root) {
      tableLayoutMatches = [];
      renderTableLayoutCss();
      return [];
    }
    const tables = topLevelEditorTables(root);
    if (!tables.length) {
      // During very large document loads the table DOM can appear after this
      // sync. Keep the stored records; they are inert until a table matches.
      tableLayoutMatches = [];
      renderTableLayoutCss();
      return [];
    }
    const previousRecords = tableLayoutRecords;
    const matches = matchTableLayoutRecords(tables, tableLayoutRecords);
    tableLayoutMatches = matches;
    tableLayoutRecords = matches.filter(Boolean);
    renderTableLayoutCss();
    const changed = tableLayoutRecords.length !== previousRecords.length ||
      tableLayoutRecords.some((record, index) => record !== previousRecords[index]);
    if (persist || changed) writeTableLayouts();
    return matches;
  }

  function tableLayoutForTable(table) {
    const index = topLevelEditorTables().indexOf(table);
    return index >= 0 ? tableLayoutMatches[index] || null : null;
  }

  function resetTableColumnWidths(table) {
    const index = topLevelEditorTables().indexOf(table);
    if (index < 0) return false;
    const record = tableLayoutMatches[index];
    if (!record) return false;
    tableLayoutRecords = tableLayoutRecords.filter((item) => item !== record);
    tableLayoutMatches[index] = null;
    renderTableLayoutCss();
    writeTableLayouts();
    showToast("已恢复自动列宽", "info", 1500);
    return true;
  }

  function tableColumnPxWidths(table) {
    const firstRow = table?.rows?.[0];
    if (!firstRow) return [];
    return Array.from(firstRow.cells).map((cell) => cell.getBoundingClientRect().width);
  }

  function tableColumnBoundaryFromEvent(event) {
    const root = tableEditorRoot();
    if (!root) return null;
    const cell = event.target?.closest?.("td, th");
    if (!cell || !root.contains(cell)) return null;
    const table = cell.closest("table");
    if (!table || table.parentElement !== root) return null;
    const row = cell.parentElement;
    const cells = row ? Array.from(row.cells) : [];
    const column = cells.indexOf(cell);
    if (column < 0 || cells.length < 2) return null;
    const rect = cell.getBoundingClientRect();
    let boundaryColumn = -1;
    let nearest = TABLE_COLUMN_HIT_WIDTH + 1;
    if (column > 0) {
      const distance = Math.abs(event.clientX - rect.left);
      if (distance <= TABLE_COLUMN_HIT_WIDTH && distance < nearest) {
        nearest = distance;
        boundaryColumn = column - 1;
      }
    }
    if (column < cells.length - 1) {
      const distance = Math.abs(event.clientX - rect.right);
      if (distance <= TABLE_COLUMN_HIT_WIDTH && distance < nearest) {
        boundaryColumn = column;
      }
    }
    return boundaryColumn >= 0 ? { root, table, column: boundaryColumn } : null;
  }

  function setTableColumnHover(active) {
    if (els.editor) els.editor.classList.toggle("app-column-resize-hover", !!active);
  }

  function onTableColumnPointerMove(event) {
    if (tableColumnDrag) return;
    setTableColumnHover(!!tableColumnBoundaryFromEvent(event));
  }

  function onTableColumnPointerDown(event) {
    if (event.button !== 0 || event.pointerType === "touch" || tableColumnDrag) return;
    const boundary = tableColumnBoundaryFromEvent(event);
    if (!boundary) return;
    const { table, column } = boundary;
    const tableIndex = topLevelEditorTables(boundary.root).indexOf(table);
    const columnCount = tableColumnCount(table);
    if (tableIndex < 0 || column >= columnCount - 1) return;
    const startPx = tableColumnPxWidths(table);
    if (startPx.length !== columnCount) return;
    const firstCell = table.rows[0]?.cells?.[0];
    const firstStyle = firstCell ? getComputedStyle(firstCell) : null;
    const minEm = firstStyle ? (parseFloat(firstStyle.getPropertyValue("--table-cell-min-width")) || 5) : 5;
    const fontSizePx = firstStyle ? (parseFloat(firstStyle.fontSize) || 16) : 16;
    const minWidth = minEm * fontSizePx;
    const recordedLayout = tableLayoutMatches[tableIndex];
    const record = recordedLayout?.columns?.length === columnCount ? recordedLayout : null;
    event.preventDefault();
    event.stopPropagation();
    tableColumnDrag = {
      pointerId: event.pointerId,
      table,
      tableIndex,
      column,
      startX: event.clientX,
      fontSizePx,
      minWidth,
      startPx,
      startTotalPx: startPx.reduce((sum, width) => sum + width, 0),
      record,
      wasGrown: !!record?.width,
      moved: false,
    };
    document.body.classList.add("resizing-table-column");
    window.addEventListener("pointermove", onTableColumnDragMove, true);
    window.addEventListener("pointerup", onTableColumnDragEnd, true);
    window.addEventListener("pointercancel", onTableColumnDragEnd, true);
  }

  function onTableColumnDragMove(event) {
    const drag = tableColumnDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const delta = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(delta) < 2) return;
    event.preventDefault();
    if (!drag.record) {
      drag.record = { header: tableHeaderSignature(drag.table), columns: [] };
      tableLayoutRecords.push(drag.record);
    }
    drag.moved = true;
    const column = drag.column;
    const px = drag.startPx.slice();
    let left = px[column] + delta;
    let right = px[column + 1] - delta;
    if (delta > 0 && right < drag.minWidth) right = drag.minWidth;
    else if (delta < 0 && left < drag.minWidth) left = drag.minWidth;
    px[column] = left;
    px[column + 1] = right;
    const totalPx = px.reduce((sum, width) => sum + width, 0);
    drag.record.columns = px.map((width) => (width / totalPx) * 100);
    if (drag.wasGrown || totalPx > drag.startTotalPx + 0.5) drag.record.width = totalPx / drag.fontSizePx;
    else delete drag.record.width;
    tableLayoutMatches[drag.tableIndex] = drag.record;
    renderTableLayoutCss();
  }

  function onTableColumnDragEnd(event) {
    const drag = tableColumnDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    tableColumnDrag = null;
    document.body.classList.remove("resizing-table-column");
    window.removeEventListener("pointermove", onTableColumnDragMove, true);
    window.removeEventListener("pointerup", onTableColumnDragEnd, true);
    window.removeEventListener("pointercancel", onTableColumnDragEnd, true);
    if (drag.moved) syncTableLayouts({ persist: true });
    setTableColumnHover(false);
  }

  /* ---------------------------------------------------------------- */
  /* Outline                                                          */
  /* ---------------------------------------------------------------- */

  function stripHeadingMarkup(value) {
    return String(value || "")
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/[*_~]/g, "")
      .replace(/<[^>]+>/g, "")
      .trim();
  }

  function parseHeadings(markdown) {
    const lines = String(markdown || "").split(/\r?\n/);
    const headings = [];
    let inFence = false;
    let fenceMarker = "";
    let inFrontMatter = false;
    let frontMatterEnded = false;
    let offset = 0;

    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      const lineStart = offset;
      offset += line.length + 1;

      if (index === 0 && line.trim() === "---") {
        inFrontMatter = true;
        continue;
      }
      if (inFrontMatter) {
        if (line.trim() === "---" || line.trim() === "...") {
          inFrontMatter = false;
          frontMatterEnded = true;
        }
        continue;
      }
      if (frontMatterEnded) frontMatterEnded = false;

      const fenceMatch = line.match(/^\s*(```+|~~~+)/);
      if (fenceMatch) {
        const marker = fenceMatch[1].slice(0, 3);
        if (!inFence) {
          inFence = true;
          fenceMarker = marker;
        } else if (marker === fenceMarker) {
          inFence = false;
        }
        continue;
      }
      if (inFence) continue;

      const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (headingMatch) {
        const text = stripHeadingMarkup(headingMatch[2]);
        if (text) {
          headings.push({
            level: headingMatch[1].length,
            text,
            line: index,
            start: lineStart,
          });
        }
      }
    }
    return headings;
  }

  function scheduleOutline(markdown) {
    if (activeKind !== "markdown") return;
    window.clearTimeout(outlineTimer);
    outlineTimer = window.setTimeout(() => {
      state.headings = parseHeadings(markdown);
      renderOutline();
    }, 180);
  }

  function renderOutline() {
    els.outlineList.innerHTML = "";
    if (!state.headings.length) {
      const empty = document.createElement("div");
      empty.className = "outline-empty";
      empty.textContent = "当前文档还没有标题。输入 # 加空格即可创建标题。";
      els.outlineList.appendChild(empty);
      return;
    }
    state.headings.forEach((heading, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `outline-item level-${heading.level}`;
      button.textContent = heading.text;
      button.title = heading.text;
      button.dataset.headingIndex = String(index);
      els.outlineList.appendChild(button);
    });
  }

  function scrollTextareaToPosition(textarea, position) {
    const before = textarea.value.slice(0, position);
    const line = before.split("\n").length;
    const style = window.getComputedStyle(textarea);
    const lineHeight = parseFloat(style.lineHeight) || 22;
    textarea.scrollTop = Math.max(0, (line - 1) * lineHeight - textarea.clientHeight / 2 + lineHeight);
  }

  function jumpToHeading(index) {
    const heading = state.headings[index];
    if (!heading || !editor) return;
    const mode = editor.getCurrentMode();
    if (mode === "sv") {
      const textarea = editor.vditor.sv.element;
      const position = Math.min(textarea.value.length, heading.start);
      textarea.focus();
      textarea.setSelectionRange(position, position);
      scrollTextareaToPosition(textarea, position);
      updateCursorStatus();
      return;
    }
    const root = getEditingRoot();
    if (!root) return;
    const domHeadings = Array.from(root.querySelectorAll("h1, h2, h3, h4, h5, h6"));
    const target = domHeadings[index];
    if (target) {
      target.scrollIntoView({ block: "start", behavior: "smooth" });
      const container = findScrollContainer(root);
      if (container) {
        const rect = target.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        if (rect.top < containerRect.top + 8) container.scrollTop -= containerRect.top + 24 - rect.top;
      }
    }
    scheduleFocusDim();
  }

  /* ---------------------------------------------------------------- */
  /* Generic dialogs and context menu                                 */
  /* ---------------------------------------------------------------- */

  function closeActiveDialog() {
    if (activeDialog) {
      const dialog = activeDialog;
      activeDialog = null;
      dialog.finish(null, { fromEscape: true });
    }
  }

  function showChoices({ title, message, buttons, cancelValue = "cancel" }) {
    return new Promise((resolve) => {
      const previousFocus = document.activeElement;
      const buttonHtml = buttons
        .map((button) => {
          const className = button.primary ? "primary-btn" : button.danger ? "danger-btn" : "ghost-btn";
          return `<button type="button" class="${className}" data-value="${escapeHtml(button.value)}">${escapeHtml(button.label)}</button>`;
        })
        .join("");
      els.modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal dialog-modal" role="dialog" aria-modal="true">
            <div class="modal-header"><h2>${escapeHtml(title)}</h2></div>
            <div class="modal-body"><p class="dialog-message">${escapeHtml(message)}</p></div>
            <div class="modal-footer">${buttonHtml}</div>
          </div>
        </div>`;
      const backdrop = els.modalRoot.firstElementChild;
      const primary = backdrop.querySelector(".primary-btn") || backdrop.querySelector("button");
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        document.removeEventListener("keydown", onKey, true);
        els.modalRoot.innerHTML = "";
        rightDock?.resumeWebViews();
        activeDialog = null;
        if (previousFocus && previousFocus.isConnected) {
          try {
            previousFocus.focus();
          } catch {
            // Ignore focus restoration failures.
          }
        }
        resolve(value);
      };
      const onKey = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(cancelValue);
        } else if (event.key === "Enter" && document.activeElement && document.activeElement.tagName !== "BUTTON") {
          event.preventDefault();
          primary?.click();
        }
      };
      rightDock?.suspendWebViews();
      activeDialog = { finish };
      document.addEventListener("keydown", onKey, true);
      $$("button[data-value]", backdrop).forEach((button) => {
        button.addEventListener("click", () => finish(button.dataset.value));
      });
      backdrop.addEventListener("mousedown", (event) => {
        if (event.target === backdrop) finish(cancelValue);
      });
      window.requestAnimationFrame(() => primary?.focus());
    });
  }

  function showPrompt({ title, label, value = "", placeholder = "", confirmText = "确定", validate, allowEmpty = false }) {
    return new Promise((resolve) => {
      const previousFocus = document.activeElement;
      els.modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal dialog-modal" role="dialog" aria-modal="true">
            <div class="modal-header"><h2>${escapeHtml(title)}</h2></div>
            <div class="modal-body">
              <div class="prompt-field">
                <label class="prompt-label" for="prompt-input">${escapeHtml(label)}</label>
                <input id="prompt-input" class="prompt-input" type="text" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off" spellcheck="false">
                <div id="prompt-error" class="prompt-error"></div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="ghost-btn" data-action="cancel">取消</button>
              <button type="button" class="primary-btn" data-action="confirm">${escapeHtml(confirmText)}</button>
            </div>
          </div>
        </div>`;
      const backdrop = els.modalRoot.firstElementChild;
      const input = $("#prompt-input", backdrop);
      const error = $("#prompt-error", backdrop);
      const confirmButton = $('[data-action="confirm"]', backdrop);
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        document.removeEventListener("keydown", onKey, true);
        els.modalRoot.innerHTML = "";
        rightDock?.resumeWebViews();
        activeDialog = null;
        if (previousFocus && previousFocus.isConnected) {
          try {
            previousFocus.focus();
          } catch {
            // Ignore focus restoration failures.
          }
        }
        resolve(result);
      };
      const submit = () => {
        const raw = input.value.trim();
        let validationError = "";
        if (validate) validationError = validate(raw) || "";
        if (!validationError && !raw && !allowEmpty) validationError = "名称不能为空";
        if (validationError) {
          error.textContent = validationError;
          input.focus();
          return;
        }
        finish(raw);
      };
      const onKey = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(null);
        } else if (event.key === "Enter") {
          event.preventDefault();
          submit();
        }
      };
      rightDock?.suspendWebViews();
      activeDialog = { finish };
      document.addEventListener("keydown", onKey, true);
      confirmButton.addEventListener("click", submit);
      $('[data-action="cancel"]', backdrop).addEventListener("click", () => finish(null));
      backdrop.addEventListener("mousedown", (event) => {
        if (event.target === backdrop) finish(null);
      });
      input.addEventListener("input", () => {
        error.textContent = "";
      });
      window.requestAnimationFrame(() => {
        input.focus();
        const dot = input.value.lastIndexOf(".");
        if (dot > 0) input.setSelectionRange(0, dot);
        else input.select();
      });
    });
  }

  function showInfoModal(title, bodyHtml, { wide = false } = {}) {
    return new Promise((resolve) => {
      const previousFocus = document.activeElement;
      els.modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal ${wide ? "info-modal" : "dialog-modal"}" role="dialog" aria-modal="true">
            <div class="modal-header">
              <h2>${escapeHtml(title)}</h2>
              <button type="button" class="modal-x" data-action="close" aria-label="关闭">×</button>
            </div>
            <div class="modal-body info-body">${bodyHtml}</div>
            <div class="modal-footer"><button type="button" class="primary-btn" data-action="close">关闭</button></div>
          </div>
        </div>`;
      const backdrop = els.modalRoot.firstElementChild;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        document.removeEventListener("keydown", onKey, true);
        els.modalRoot.innerHTML = "";
        rightDock?.resumeWebViews();
        activeDialog = null;
        if (previousFocus && previousFocus.isConnected) {
          try {
            previousFocus.focus();
          } catch {
            // Ignore focus restoration failures.
          }
        }
        resolve();
      };
      const onKey = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish();
        }
      };
      rightDock?.suspendWebViews();
      activeDialog = { finish };
      document.addEventListener("keydown", onKey, true);
      $$('[data-action="close"]', backdrop).forEach((button) => button.addEventListener("click", finish));
      backdrop.addEventListener("mousedown", (event) => {
        if (event.target === backdrop) finish();
      });
      window.requestAnimationFrame(() => {
        const button = $('[data-action="close"]', backdrop);
        if (button) button.focus();
      });
    });
  }

  function showShortcuts() {
    const row = (label, keys) => `<div class="shortcut-row"><span>${label}</span><kbd>${keys}</kbd></div>`;
    showInfoModal(
      "键盘快捷键",
      `<div class="shortcut-grid">
        <div class="shortcut-group">
          <h3>文件</h3>
          ${row("新建", "Ctrl+N")}
          ${row("打开文件", "Ctrl+O")}
          ${row("添加工作区", "Ctrl+Shift+O")}
          ${row("保存", "Ctrl+S")}
          ${row("另存为", "Ctrl+Shift+S")}
          ${row("导出 HTML", "Ctrl+Shift+E")}
          ${row("导出 PDF", "Ctrl+Alt+P")}
          <h3>编辑</h3>
          ${row("查找", "Ctrl+F")}
          ${row("替换", "Ctrl+H")}
          ${row("查找下一个 / 上一个", "F3 / Shift+F3")}
        </div>
        <div class="shortcut-group">
          <h3>视图</h3>
          ${row("即时渲染", "Ctrl+Alt+1")}
          ${row("源代码模式", "Ctrl+Alt+2")}
          ${row("分屏预览", "Ctrl+Alt+3")}
          ${row("切换侧栏", "Ctrl+Shift+L")}
          ${row("聚焦模式", "F8")}
          ${row("打字机模式", "F9")}
          ${row("设置", "Ctrl+,")}
          <h3>编辑器中</h3>
          ${row("加粗 / 斜体 / 链接", "Ctrl+B / I / K")}
          ${row("打开链接", "Ctrl+单击")}
        </div>
      </div>`,
      { wide: true }
    );
  }

  function showAbout() {
    showInfoModal(
      "关于 App Typora",
      `<div class="about-hero">
        <img src="${APP_ORIGIN}/assets/icon.png" alt="">
        <div>
          <h3>App Typora</h3>
          <p>版本 ${escapeHtml(state.version || "0.4.0")} · 离线 Markdown 与纯文本编辑器</p>
        </div>
      </div>
      <p>支持本地预览 Word、PDF、Excel 与 CSV，独立实现了即时渲染、文件树、大纲、聚焦/打字机模式、查找替换以及 HTML/PDF 导出等核心功能。</p>
      <p>编辑器内核使用开源项目 Vditor（MIT），桌面壳使用 Electron（MIT）。App Typora 自身代码以 MIT 许可发布。</p>
      <p>本项目与 Typora 官方及其开发者无关，也不是 Typora 的替代品或衍生版本。</p>`,
      { wide: true }
    );
  }

  function hideContextMenu() {
    const wasOpen = !els.contextMenu.hidden;
    if (contextMenuDismiss) {
      document.removeEventListener("mousedown", contextMenuDismiss, true);
      contextMenuDismiss = null;
    }
    els.contextMenu.hidden = true;
    els.contextMenu.innerHTML = "";
    if (wasOpen) rightDock?.resumeWebViews?.();
  }

  function showContextMenu(clientX, clientY, items) {
    hideContextMenu();
    rightDock?.suspendWebViews?.();
    for (const item of items) {
      if (item.separator) {
        const separator = document.createElement("div");
        separator.className = "context-sep";
        els.contextMenu.appendChild(separator);
        continue;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.label;
      button.disabled = !!item.disabled;
      if (item.title) button.title = item.title;
      if (item.danger) button.classList.add("danger");
      button.addEventListener("click", () => {
        hideContextMenu();
        item.action();
      });
      els.contextMenu.appendChild(button);
    }
    els.contextMenu.hidden = false;
    const rect = els.contextMenu.getBoundingClientRect();
    const left = Math.min(clientX, window.innerWidth - rect.width - 8);
    const top = Math.min(clientY, window.innerHeight - rect.height - 8);
    els.contextMenu.style.left = Math.max(6, left) + "px";
    els.contextMenu.style.top = Math.max(6, top) + "px";

    contextMenuDismiss = (event) => {
      if (!els.contextMenu.contains(event.target)) hideContextMenu();
    };
    window.setTimeout(() => {
      if (contextMenuDismiss) document.addEventListener("mousedown", contextMenuDismiss, true);
    }, 0);
  }

  function hideExportMenu() {
    els.exportMenu.hidden = true;
    els.btnExport.setAttribute("aria-expanded", "false");
  }

  /* ---------------------------------------------------------------- */
  /* Editor integration                                               */
  /* ---------------------------------------------------------------- */

  function editorToolbar() {
    return [
      "undo",
      "redo",
      "|",
      "headings",
      "bold",
      "italic",
      "strike",
      "link",
      "|",
      "list",
      "ordered-list",
      "check",
      "|",
      "quote",
      "code",
      "inline-code",
      "table",
      {
        name: "app-table",
        tip: "表格操作（光标放在表格内时可用）",
        icon: ICON.tableOps,
        click: (event) => {
          if (event) event.preventDefault();
          openTableOperationsMenu(event?.currentTarget);
        },
      },
      "|",
      {
        name: "app-image",
        tip: "插入图片",
        icon: ICON.image,
        click: (event) => {
          if (event) event.preventDefault();
          insertImageFlow();
        },
      },
      {
        name: "app-math",
        tip: "插入数学公式块",
        icon: ICON.math,
        click: (event) => {
          if (event) event.preventDefault();
          insertMathBlock();
        },
      },
      {
        name: "app-mermaid",
        tip: "插入文本绘图",
        icon: ICON.mermaid,
        click: (event) => {
          if (event) event.preventDefault();
          insertMermaidBlock();
        },
      },
      "|",
      "outdent",
      "indent",
      "|",
      "fullscreen",
      { name: "both", className: "app-hidden-tool" },
      { name: "edit-mode", className: "app-hidden-tool" },
    ];
  }

  function initEditor() {
    const spec = themeSpec();
    try {
      editor = new Vditor("editor", {
        height: "100%",
        width: "100%",
        cdn: VENDOR_CDN,
        plantuml: { renderer: window.drawings.localPlant },
        mode: "ir",
        theme: spec.editorTheme,
        icon: "ant",
        lang: "zh_CN",
        value: "",
        placeholder: "开始写作…",
        typewriterMode: state.settings.typewriterMode,
        cache: { enable: false },
        counter: { enable: false },
        outline: { enable: false, position: "left" },
        toolbar: editorToolbar(),
        toolbarConfig: { hide: false, pin: true },
        preview: {
          delay: 220,
          maxWidth: state.settings.editorWidth,
          mode: "both",
          theme: {
            current: spec.contentTheme,
            path: VENDOR_CDN + "/dist/css/content-theme",
          },
          hljs: {
            enable: true,
            lineNumber: false,
            style: spec.codeTheme,
            defaultLang: "",
          },
          math: {
            engine: "KaTeX",
            inlineDigit: true,
          },
          markdown: { ...MARKDOWN_CONFIG },
          render: { media: { enable: false } },
        },
        link: { isOpen: false },
        image: { isPreview: false },
        after: () => {
          editorReady = true;
          window.drawings.connect(editor, () => state.readOnly, () => markDirtyForProgrammaticEdit(600));
          afterEditorReady().catch((error) => {
            console.error(error);
            showToast("初始化编辑器时出错：" + (error?.message || error), "error", 5000);
          });
        },
        input: () => {
          onEditorInputCallback();
        },
        keydown: () => {},
      });
    } catch (error) {
      console.error(error);
      showToast("编辑器加载失败：" + (error?.message || error), "error", 6000);
      return;
    }

    els.editor.addEventListener("beforeinput", insertParagraphBeforeHeading, true);
    els.editor.addEventListener("input", onDomInput, true);
    els.editor.addEventListener("paste", pasteTableLines, true);
    els.editor.addEventListener("click", onEditorClick, true);
    els.editor.addEventListener("auxclick", onEditorClick, true);
    els.editor.addEventListener("contextmenu", onEditorContextMenu, true);
    els.editor.addEventListener("focusin", scheduleTableToolbarRefresh);
    els.editor.addEventListener("pointermove", onTableColumnPointerMove, true);
    els.editor.addEventListener("pointerdown", onTableColumnPointerDown, true);
    els.editor.addEventListener("pointerleave", () => setTableColumnHover(false), true);
  }

  async function afterEditorReady() {
    bindIRComposition();
    applyAllSettings({ persist: false });
    updateModeUI();
    const info = state.initialInfo || {};

    for (const item of info.workspaces || []) roots.push(workspace(item.path, item.alias));
    renderRoots();
    if (info.initialFolder) await openFolder(info.initialFolder, { silent: true });

    if (info.initialFile) {
      const opened = await openFilePath(info.initialFile, { skipConfirm: true, silent: true });
      if (!opened || formats.kind(info.initialFile) === "external") await createDocumentWithContent("", { skipConfirm: true });
    } else {
      await createDocumentWithContent(WELCOME_MARKDOWN, { name: "欢迎使用.md", skipConfirm: true });
    }

    if (!info.initialFile) {
      // Keep the welcome document as a clean, untitled draft.
      setDirty(false);
    }
    applyReadOnlyMode();
    applyEditorWidth();
    if (window.ResizeObserver && !editorWidthObserver) {
      editorWidthObserver = new ResizeObserver(() => {
        window.requestAnimationFrame(() => applyEditorWidth());
      });
      editorWidthObserver.observe(els.workspace);
      editorWidthObserver.observe(els.editorHost);
    }
    focusEditor();
    scheduleEditorSync(0);
    updateWordCount(editor.getValue());
    scheduleOutline(editor.getValue());
    window.initUpdates({
      save: () => saveDocument(),
      dirty: () => state.dirty || (!preview && currentValue() !== state.savedContent),
      busy: () => !!activeDialog || state.saving || state.busyExport,
      notify: showToast,
      primary: state.isPrimaryWindow,
    });
  }

  function focusEditor() {
    if (preview) return;
    if (activeKind === "text") return plain.focus();
    if (!editor) return;
    try {
      editor.focus();
    } catch {
      // Ignore focus errors while Vditor is switching modes.
    }
  }

  async function setEditorValue(markdown) {
    if (!editor) return;
    setSuppressed(() => {
      editor.setValue(markdown, false);
    });
    // Let Vditor finish any deferred processing without marking the load dirty.
    const load = opening;
    await sleep(120);
    if (load !== opening || activeKind !== "markdown") return;
    // Vditor/Lute canonicalizes Markdown on round-trip (table alignment, task-list
    // casing, list spacing). Use that canonical text as the clean baseline so
    // opening a document never shows a false "unsaved changes" marker.
    state.dirtyGraceUntil = 0;
    if (isTxt()) return;
    state.savedContent = editor.getValue();
    setDirty(false);
    scheduleEditorSync(0);
    scheduleTableToolbarRefresh();
    syncTableLayouts();
  }

  async function createDocumentWithContent(content, { name = "未命名.md", skipConfirm = false } = {}) {
    if (!skipConfirm) {
      const allowed = await confirmDiscardChanges();
      if (!allowed) return false;
    }
    opening++;
    state.currentFilePath = null;
    state.readOnly = false;
    tableLayoutRecords = [];
    tableLayoutMatches = [];
    renderTableLayoutCss();
    markActiveTreeFile();
    showDocument("markdown");
    state.untitledName = name;
    state.currentEol = "\n";
    state.currentBom = false;
    state.savedContent = content;
    state.headings = [];
    setBaseForCurrentDocument();
    await setEditorValue(content);
    closeFindBar({ focusEditor: false });
    applyReadOnlyMode();
    applyEditorWidth();
    refreshDocumentChrome();
    updateWordCount(content);
    scheduleOutline(content);
    if (editor) editor.focus();
    return true;
  }

  async function newDocument({ welcome = false } = {}) {
    return createDocumentWithContent(welcome ? WELCOME_MARKDOWN : "", {
      name: welcome ? "欢迎使用.md" : "未命名.md",
    });
  }

  async function confirmDiscardChanges() {
    if (!state.dirty) return true;
    const choice = await showChoices({
      title: "未保存的更改",
      message: `“${displayName()}” 有尚未保存的更改，是否先保存？`,
      buttons: [
        { value: "save", label: "保存", primary: true },
        { value: "discard", label: "不保存" },
        { value: "cancel", label: "取消" },
      ],
      cancelValue: "cancel",
    });
    if (choice === "save") {
      return await saveDocument();
    }
    return choice === "discard";
  }

  /* ---------------------------------------------------------------- */
  /* Saving and opening                                               */
  /* ---------------------------------------------------------------- */

  async function saveDocument({ saveAs = false, silent = false, forClose = false } = {}) {
    if (preview || !editor || state.saving || state.readOnly) return false;
    const markdown = currentValue();
    if (!saveAs && state.currentFilePath && !state.dirty && markdown === state.savedContent) {
      if (!silent) showToast("已保存", "success", 1000);
      return true;
    }
    state.saving = true;
    try {
      const previousPath = state.currentFilePath;
      let filePath = previousPath;

      if (saveAs || !filePath) {
        const options = {
          title: saveAs || filePath ? "另存为 Markdown 文件" : "保存 Markdown 文件",
        };
        if (filePath) {
          options.defaultPath = filePath;
          if (isTxt()) options.title = "另存为 TXT 文件";
          else if (activeKind === "text") options.title = "另存为纯文本";
        } else if (state.rootFolder) {
          options.defaultPath = joinFsPath(state.rootFolder, state.untitledName || "未命名.md");
        } else {
          options.defaultPath = state.untitledName === "欢迎使用.md" ? "欢迎使用.md" : "未命名.md";
        }
        const chosen = await api.saveFileDialog(options);
        if (!chosen) return false;
        filePath = formats.extension(chosen) ? chosen : chosen + "." + (formats.extension(filePath) || "md");
        if (!formats.writable(filePath)) throw new Error("仅可保存为 Markdown 或支持的纯文本格式");
      }

      const payloadContent = (state.currentBom ? "\uFEFF" : "") + markdown.replace(/\n/g, state.currentEol);
      await api.writeFile(filePath, payloadContent);

      const value = currentValue();
      state.currentFilePath = filePath;
      if (formats.kind(filePath) === "markdown" && !isSamePath(previousPath, filePath)) {
        writeTableLayouts(filePath, tableLayoutRecords);
      }
      state.savedContent = markdown;
      if (!isSamePath(previousPath, filePath) && isTxt(filePath)) {
        displayTxt(value);
      } else if (!isTxt(filePath) && (isTxt(previousPath) || formats.kind(filePath) !== activeKind)) {
        showDocument(formats.kind(filePath));
        if (activeKind === "text") plain.value = value;
        else await setEditorValue(value);
        updateCursorStatus();
      }
      setBaseForCurrentDocument();
      refreshDocumentChrome();
      addRecentFile(filePath);

      const latest = currentValue();
      setDirty(latest !== state.savedContent);
      if (rootFor(filePath) && (saveAs || !isSamePath(previousPath, filePath))) await refreshTree();
      markActiveTreeFile();

      if (!silent) showToast(forClose ? "已保存" : "已保存", "success", 1400);
      return true;
    } catch (error) {
      showToast("保存失败：" + (error?.message || error), "error", 5000);
      return false;
    } finally {
      state.saving = false;
    }
  }

  function decodeDocumentContent(raw) {
    let content = String(raw || "");
    const bom = content.charCodeAt(0) === 0xfeff;
    if (bom) content = content.slice(1);
    const eol = content.includes("\r\n") ? "\r\n" : "\n";
    content = content.replace(/\r\n?/g, "\n");
    return { content, eol, bom };
  }

  async function openFilePath(filePath, { skipConfirm = false, addRecent = true, silent = false } = {}) {
    if (!filePath || state.saving) return false;
    if (formats.kind(filePath) === "external") return openExternally(filePath);
    const request = ++opening;
    if (!skipConfirm) {
      const allowed = await confirmDiscardChanges();
      if (!allowed) return false;
    }
    let acquiredLock = null;
    let committed = false;
    const previousReadOnly = state.readOnly;
    try {
      const original = currentValue();
      const result = await api.openFile(filePath);
      if (result.acquired && formats.writable(result.path)) acquiredLock = result.path;
      const kind = formats.kind(result.path);
      const reader = result.bytes ? await window.prepareReader(kind, result.bytes, result.path) : null;
      if (request !== opening || state.saving || currentValue() !== original) {
        reader?.dispose();
        if (request === opening) showToast("当前文档发生变化，请重新打开目标文件", "info");
        if (acquiredLock) api.releaseFile(acquiredLock).catch(() => {});
        acquiredLock = null;
        return false;
      }
      const decoded = decodeDocumentContent(result.content);
      const lockReadOnly = !!formats.writable(result.path) && !result.editable;
      state.readOnly = lockReadOnly;
      state.currentFilePath = result.path;
      tableLayoutRecords = kind === "markdown" ? readTableLayouts(result.path) : [];
      tableLayoutMatches = [];
      renderTableLayoutCss();
      state.savedContent = decoded.content;
      state.currentEol = decoded.eol;
      state.currentBom = decoded.bom;
      setBaseForCurrentDocument();
      if (isTxt()) {
        displayTxt(decoded.content);
      } else {
        showDocument(kind, reader);
        if (kind === "markdown") await setEditorValue(decoded.content);
        else {
          if (kind === "text") {
            plain.value = decoded.content;
            plain.setSelectionRange(0, 0);
            plain.scrollTo(0, 0);
            plain.focus();
          }
          setDirty(false);
        }
        closeFindBar({ focusEditor: false });
        updateModeUI();
      }

      applyReadOnlyMode();
      applyEditorWidth();
      if (kind === "markdown") syncTableLayouts();
      refreshDocumentChrome();
      addRecentFile(result.path);
      const loadedMarkdown = currentValue();
      updateWordCount(loadedMarkdown);
      scheduleOutline(loadedMarkdown);
      updateCursorStatus();
      markActiveTreeFile();
      committed = true;
      acquiredLock = null;
      if (!silent) showToast("已打开 " + baseName(result.path), "info", 1500);
      return true;
    } catch (error) {
      if (!committed) state.readOnly = previousReadOnly;
      if (acquiredLock) api.releaseFile(acquiredLock).catch(() => {});
      showToast("打开失败：" + (error?.message || error), "error", 4500);
      return false;
    }
  }

  function captureEditorReadingState() {
    if (activeKind === "text") {
      return { kind: "text", scrollTop: plain.scrollTop };
    }
    if (preview || !editor) return null;
    const mode = readUiMode();
    if (mode === "ir") {
      const root = getEditingRoot();
      const container = root ? (findScrollContainer(root) || root) : null;
      const view = { kind: "markdown", mode, scrollTop: container?.scrollTop || 0, heading: null };
      if (root && container) {
        const headings = Array.from(root.querySelectorAll("h1, h2, h3, h4, h5, h6"));
        const headingText = item => String(item.textContent || "").replace(/\s+/g, " ").trim();
        const containerRect = container.getBoundingClientRect();
        let index = -1;
        let offset = 0;
        for (let i = 0; i < headings.length; i++) {
          const rect = headings[i].getBoundingClientRect();
          if (rect.top <= containerRect.top + 12) {
            index = i;
            offset = rect.top - containerRect.top;
          } else {
            break;
          }
        }
        if (index >= 0) {
          const text = headingText(headings[index]);
          let occurrence = 0;
          for (let i = 0; i <= index; i++) {
            if (headingText(headings[i]) === text) occurrence++;
          }
          view.heading = { index, offset, text, occurrence: occurrence - 1 };
        }
      }
      return view;
    }
    if (mode === "source" || mode === "split") {
      return {
        kind: "markdown",
        mode,
        sourceScroll: editor.vditor.sv?.element?.scrollTop || 0,
        previewScroll: mode === "split" ? (editor.vditor.preview?.element?.scrollTop || 0) : 0,
      };
    }
    return null;
  }

  function restoreEditorReadingState(view) {
    if (!view) return;
    if (view.kind === "text") {
      plain.scrollTop = view.scrollTop;
      return;
    }
    if (preview || !editor) return;
    if (view.mode === "ir") {
      const root = getEditingRoot();
      const container = root ? (findScrollContainer(root) || root) : null;
      if (!container) return;
      if (view.heading) {
        const headings = Array.from(root.querySelectorAll("h1, h2, h3, h4, h5, h6"));
        const matches = view.heading.text
          ? headings.filter(item => String(item.textContent || "").replace(/\s+/g, " ").trim() === view.heading.text)
          : [];
        const target = matches[view.heading.occurrence] || headings[view.heading.index];
        if (target) {
          const rect = target.getBoundingClientRect();
          const containerRect = container.getBoundingClientRect();
          container.scrollTop += rect.top - containerRect.top - view.heading.offset;
          return;
        }
      }
      container.scrollTop = view.scrollTop;
      return;
    }
    if (view.mode === "source" || view.mode === "split") {
      const textarea = editor.vditor.sv?.element;
      if (textarea) textarea.scrollTop = view.sourceScroll;
      if (view.mode === "split") {
        const previewElement = editor.vditor.preview?.element;
        if (previewElement) previewElement.scrollTop = view.previewScroll;
      }
    }
  }

  async function refreshReadOnlyDocument(savedPath) {
    if (!state.readOnly || !isSamePath(savedPath, state.currentFilePath) || state.dirty) return;
    const request = opening;
    const targetPath = state.currentFilePath;
    try {
      const result = await api.readFile(targetPath);
      if (!state.readOnly || request !== opening || !isSamePath(targetPath, state.currentFilePath) || state.dirty) return;
      const decoded = decodeDocumentContent(result.content);
      const view = captureEditorReadingState();
      if (activeKind === "text") {
        plain.value = decoded.content;
      } else {
        setSuppressed(() => editor.setValue(decoded.content, false));
        await sleep(120);
        if (!state.readOnly || request !== opening || !isSamePath(targetPath, state.currentFilePath)) return;
        if (isTxt()) txtSnapshot = { source: decoded.content, rendered: editor.getValue() };
      }
      state.savedContent = decoded.content;
      state.currentEol = decoded.eol;
      state.currentBom = decoded.bom;
      setDirty(false);
      applyReadOnlyMode();
      applyEditorWidth();
      restoreEditorReadingState(view);
      if (view?.mode === "split") window.setTimeout(() => restoreEditorReadingState(view), 250);
      const loaded = currentValue();
      updateWordCount(loaded);
      scheduleOutline(loaded);
      updateCursorStatus();
      if (state.findOpen) recomputeFind({ keepCurrent: true, select: false });
      refreshDocumentChrome();
    } catch {
      // Keep the previous content if the saved version cannot be read.
    }
  }

  async function openFileDialog() {
    const filePath = await api.openFileDialog();
    if (filePath) await openFilePath(filePath);
  }

  async function openRecentFile(filePath) {
    if (!filePath) return;
    await openFilePath(filePath);
  }

  function pathFromDocOrFs(filePath) {
    if (!filePath) return null;
    if (filePath.startsWith("doc://")) {
      const fromDoc = docUrlToFsPath(filePath);
      if (fromDoc) return fromDoc;
    }
    if (filePath.startsWith("file:")) {
      try {
        const url = new URL(filePath);
        if (url.protocol === "file:") {
          return decodeURIComponent(url.pathname).replace(/^\/([a-zA-Z]:)/, "$1").replace(/\//g, "\\");
        }
      } catch {
        return null;
      }
    }
    if (/^[a-zA-Z]:[\\/]/.test(filePath)) return filePath;
    return null;
  }

  function resolveLinkPath(href, basePath) {
    if (!href || href.startsWith("#")) return null;
    const direct = pathFromDocOrFs(href);
    if (direct) return direct;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href)) return null;
    if (!basePath) return null;
    try {
      const url = new URL(href, pathToDocUrl(dirName(basePath))).href;
      return docUrlToFsPath(url);
    } catch {
      return null;
    }
  }

  function initRightDock() {
    if (typeof window.createRightDock !== "function") return;
    rightDock = window.createRightDock({
      getTheme: () => state.settings.theme,
      showToast,
      resolveLocalPath: resolveLinkPath,
      closeMainFind: () => closeFindBar({ focusEditor: false }),
      onVisibilityChange: (visible) => {
        els.btnRightDock?.setAttribute("aria-pressed", String(visible));
        els.btnRightDock?.classList.toggle("active", visible);
      },
    });
  }

  function addRecentFile(filePath) {
    if (!filePath) return;
    if (!state.recentFiles.some((item) => isSamePath(item, filePath))) {
      state.recentFiles = [filePath, ...state.recentFiles].slice(0, 12);
      renderRecentFiles();
    }
    api.addRecent(filePath).catch(() => {});
  }

  /* ---------------------------------------------------------------- */
  /* Folder tree                                                      */
  /* ---------------------------------------------------------------- */

  function setSidebarTab(tab) {
    state.sidebarTab = tab === "outline" ? "outline" : "files";
    const isFiles = state.sidebarTab === "files";
    els.tabFiles.classList.toggle("active", isFiles);
    els.tabOutline.classList.toggle("active", !isFiles);
    els.tabFiles.setAttribute("aria-selected", String(isFiles));
    els.tabOutline.setAttribute("aria-selected", String(!isFiles));
    els.filesPanel.hidden = !isFiles;
    els.outlinePanel.hidden = isFiles;
  }

  function toggleSidebar(force) {
    const next = typeof force === "boolean" ? force : !state.sidebarVisible;
    state.sidebarVisible = next;
    els.sidebar.classList.toggle("collapsed", !next);
    els.sidebarToggle.setAttribute("aria-expanded", String(next));
    applyEditorWidth();
    window.setTimeout(() => {
      window.dispatchEvent(new Event("resize"));
      applyEditorWidth();
    }, 220);
  }

  async function openFolderDialog() {
    const folder = await api.openFolderDialog();
    if (folder) await openFolder(folder);
  }

  function workspace(path, alias = "") {
    return { path, alias, expanded: new Set() };
  }

  function rootFor(filePath) {
    return roots.find(root => isPathInside(root.path, filePath));
  }

  async function saveRoots() {
    await api.setWorkspaces(roots.map(({ path, alias }) => ({ path, alias })));
  }

  function applySharedWorkspaces(items) {
    if (!Array.isArray(items)) return;
    const previous = new Map(roots.map(root => [normalizeCompare(root.path), root]));
    const next = [];
    for (const item of items) {
      if (!item || typeof item.path !== "string") continue;
      const key = normalizeCompare(item.path);
      if (next.some(root => normalizeCompare(root.path) === key)) continue;
      const old = previous.get(key);
      next.push({
        path: item.path,
        alias: typeof item.alias === "string" ? item.alias : "",
        expanded: old ? old.expanded : new Set(),
      });
    }
    roots.length = 0;
    roots.push(...next);
    renderRoots();
    refreshTree().catch(() => {});
  }

  async function openFolder(folder, { silent = false } = {}) {
    if (!folder) return false;
    setSidebarTab("files");
    if (!silent) toggleSidebar(true);
    let root = roots.find(item => isSamePath(item.path, folder));
    if (!root) {
      root = workspace(folder);
      roots.push(root);
      await saveRoots();
      renderRoots();
    }
    if (!silent) root.node?.scrollIntoView({ block: "nearest" });
    return true;
  }

  function renderRoots() {
    els.emptyFolder.hidden = !!roots.length;
    els.folderView.hidden = !roots.length;
    const nodes = roots.map(root => {
      if (!root.node) {
        root.node = treeNode({ path: root.path, name: root.alias || baseName(root.path) || root.path,
          isDirectory: true }, 0, root);
      }
      return root.node;
    });
    els.fileTree.replaceChildren(...nodes);
    if (!state.currentFilePath) setBaseForCurrentDocument();
    markActiveTreeFile();
    refreshDocumentChrome();
  }

  function treeNode(entry, depth, root) {
    const node = document.createElement("div");
    node.className = "tree-node";
    node.dataset.path = entry.path;
    node.dataset.dir = String(entry.isDirectory);
    node.dataset.depth = String(depth);

    const row = document.createElement("div");
    row.className = "tree-row";
    row.style.paddingLeft = 4 + depth * 14 + "px";
    row.setAttribute("role", "treeitem");
    row.title = entry.path;

    const twisty = document.createElement(entry.isDirectory ? "button" : "span");
    if (entry.isDirectory) {
      twisty.type = "button";
      twisty.className = "tree-twisty";
      twisty.setAttribute("aria-label", "展开或折叠文件夹");
      twisty.innerHTML = ICON.chevron;
    } else {
      twisty.className = "tree-twisty empty";
    }
    row.appendChild(twisty);

    const icon = document.createElement("span");
    icon.className = "tree-icon " + (entry.isDirectory ? "folder" : "file");
    if (!entry.isDirectory) icon.dataset.kind = formats.kind(entry.name);
    icon.innerHTML = entry.isDirectory ? ICON.folder : ICON.file;
    row.appendChild(icon);

    const label = document.createElement("span");
    label.className = "tree-label";
    label.textContent = entry.name;
    row.appendChild(label);
    node.appendChild(row);
    node.workspace = root;
    if (!depth) {
      node.classList.add("workspace-root");
      row.draggable = true;
    }
    if (entry.isDirectory) {
      const children = document.createElement("div");
      children.className = "tree-children";
      node.appendChild(children);
      row.setAttribute("aria-expanded", "false");
    } else {
      node.classList.toggle("active", isSamePath(entry.path, state.currentFilePath));
    }
    return node;
  }

  function markActiveTreeFile() {
    $("#btn-locate").disabled = !rootFor(state.currentFilePath);
    for (const node of $$('.tree-node[data-dir="false"]', els.fileTree)) {
      node.classList.toggle("active", isSamePath(node.dataset.path, state.currentFilePath));
    }
  }

  // Only expanded branches read the disk. Ignore late responses after a collapse or refresh.
  async function loadBranch(node) {
    const root = node.workspace;
    const path = node.dataset.path;
    const expanded = root.expanded.has(normalizeCompare(path));
    const children = node.lastElementChild;
    const ticket = Symbol();
    node.ticket = ticket;
    node.classList.toggle("expanded", expanded);
    node.firstElementChild.setAttribute("aria-expanded", String(expanded));
    if (!expanded) {
      children.replaceChildren();
      return;
    }
    let entries, error;
    try {
      entries = (await api.readDir(path)).filter(item => item.isDirectory || formats.kind(item.name));
    } catch {
      error = "无法读取此文件夹";
    }
    if (node.ticket !== ticket || !node.isConnected) return;
    if (!entries?.length) {
      const message = document.createElement("div");
      message.className = "tree-empty";
      message.textContent = error || "没有可显示的文件";
      children.replaceChildren(message);
      return;
    }
    const nodes = entries.map(entry => treeNode(entry, Number(node.dataset.depth) + 1, root));
    children.replaceChildren(...nodes);
    for (const child of nodes) {
      if (node.ticket !== ticket || !node.isConnected) return;
      if (child.dataset.dir === "true" && root.expanded.has(normalizeCompare(child.dataset.path))) {
        await loadBranch(child);
      }
    }
  }

  async function toggleDirectoryNode(node) {
    const expanded = node.workspace.expanded;
    const key = normalizeCompare(node.dataset.path);
    if (expanded.has(key)) expanded.delete(key);
    else expanded.add(key);
    await loadBranch(node);
  }

  async function refreshTree() {
    await Promise.all(roots.map(root => loadBranch(root.node)));
    markActiveTreeFile();
  }

  async function locateFile() {
    const file = state.currentFilePath;
    const root = rootFor(file);
    if (!root) return;
    setSidebarTab("files");
    for (let dir = dirName(file); dir && isPathInside(root.path, dir); dir = dirName(dir)) {
      root.expanded.add(normalizeCompare(dir));
      if (isSamePath(dir, root.path)) break;
    }
    await loadBranch(root.node);
    if (file !== state.currentFilePath) return;
    const target = $$('.tree-node[data-dir="false"]', root.node).find(node => isSamePath(node.dataset.path, file));
    if (!target) return showToast("当前文件未在目录中找到", "info");
    markActiveTreeFile();
    target.firstElementChild.scrollIntoView({ block: "center", inline: "nearest" });
    $("#tree-scroll").scrollLeft = Math.max(0, Number(target.dataset.depth) * 14 - 24);
  }

  function bindWorkspaceActions() {
    $("#btn-add-root").addEventListener("click", openFolderDialog);
    $("#btn-locate").addEventListener("click", locateFile);
    $("#btn-collapse").addEventListener("click", () => {
      for (const root of roots) root.expanded.clear();
      refreshTree();
    });
    els.btnRefreshTree.addEventListener("click", refreshTree);
    let dragged;
    const clearDrop = () => {
      for (const root of roots) root.node.classList.remove("drop-before", "drop-after");
    };
    els.fileTree.addEventListener("dragstart", event => {
      const row = event.target.closest(".workspace-root > .tree-row");
      if (!row) return;
      dragged = row.parentElement.workspace;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("application/x-app-typora-root", "root");
    });
    els.fileTree.addEventListener("dragover", event => {
      if (!dragged) return;
      const row = event.target.closest(".workspace-root > .tree-row");
      clearDrop();
      if (!row || row.parentElement.workspace === dragged) return;
      event.preventDefault();
      const rect = row.getBoundingClientRect();
      row.parentElement.classList.add(event.clientY < rect.top + rect.height / 2 ? "drop-before" : "drop-after");
    });
    els.fileTree.addEventListener("drop", event => {
      const target = event.target.closest(".drop-before, .drop-after");
      if (!dragged || !target) return;
      event.preventDefault();
      roots.splice(roots.indexOf(dragged), 1);
      const index = roots.indexOf(target.workspace) + Number(target.classList.contains("drop-after"));
      roots.splice(index, 0, dragged);
      clearDrop();
      dragged = null;
      renderRoots();
      saveRoots();
    });
    els.fileTree.addEventListener("dragend", () => {
      dragged = null;
      clearDrop();
    });
  }

  async function editAlias(root) {
    const alias = await showPrompt({ title: "设置工作区别名", label: "显示名称（清空可恢复原名）",
      value: root.alias || baseName(root.path), allowEmpty: true });
    if (alias === null) return;
    root.alias = alias;
    $(".tree-label", root.node).textContent = alias || baseName(root.path) || root.path;
    await saveRoots();
  }

  async function removeRoot(node) {
    const index = roots.findIndex(root => root.node === node);
    if (index < 0) return;
    roots.splice(index, 1);
    renderRoots();
    await saveRoots();
  }

  function selectedTreeFolder() {
    return state.rootFolder || "";
  }

  async function handleNewFile(parentDir, root = rootFor(parentDir)) {
    const targetParent = parentDir || selectedTreeFolder();
    if (!targetParent) return;
    const name = await showPrompt({
      title: "新建 Markdown 或纯文本文件",
      label: "文件名",
      value: "未命名.md",
      placeholder: "例如：读书笔记.md",
      confirmText: "创建",
      validate: (value) => {
        if (/[\\/:*?"<>|]/.test(value)) return '文件名不能包含 \\ / : * ? " < > |';
        return "";
      },
    });
    if (!name) return;
    if (!(await confirmDiscardChanges())) return;
    const fileName = /\.[^./\\]+$/.test(name) ? name : name + ".md";
    try {
      const title = stemName(fileName) || "未命名";
      const result = await api.createFile(targetParent, fileName, formats.kind(fileName) === "text" ? "" : `# ${title}\n\n`);
      root?.expanded.add(normalizeCompare(targetParent));
      await refreshTree();
      await openFilePath(result.path, { skipConfirm: true });
    } catch (error) {
      showToast("创建失败：" + (error?.message || error), "error", 4000);
    }
  }

  async function handleNewFolder(parentDir, root = rootFor(parentDir)) {
    const targetParent = parentDir || selectedTreeFolder();
    if (!targetParent) return;
    const name = await showPrompt({
      title: "新建文件夹",
      label: "文件夹名称",
      value: "",
      placeholder: "例如：项目资料",
      confirmText: "创建",
      validate: (value) => {
        if (/[\\/:*?"<>|]/.test(value)) return '名称不能包含 \\ / : * ? " < > |';
        return "";
      },
    });
    if (!name) return;
    try {
      await api.createFolder(targetParent, name);
      root?.expanded.add(normalizeCompare(targetParent));
      await refreshTree();
    } catch (error) {
      showToast("创建失败：" + (error?.message || error), "error", 4000);
    }
  }

  async function handleRename(targetPath) {
    const oldName = baseName(targetPath);
    const newName = await showPrompt({
      title: "重命名",
      label: "新名称",
      value: oldName,
      confirmText: "重命名",
      validate: (value) => {
        if (/[\\/:*?"<>|]/.test(value)) return '名称不能包含 \\ / : * ? " < > |';
        return "";
      },
    });
    if (!newName || newName === oldName) return;
    if (isSamePath(targetPath, state.currentFilePath) && (formats.kind(newName) !== formats.kind(targetPath) || isTxt(newName) !== isTxt(targetPath))) {
      showToast("请先关闭文件再更改文件类型", "info");
      return;
    }
    try {
      const result = await api.renameEntry(targetPath, newName);
      const newPath = result.path;
      const previousCurrentPath = state.currentFilePath;
      const affectsCurrent = state.currentFilePath && isPathInside(targetPath, state.currentFilePath);

      if (affectsCurrent) {
        const suffix = state.currentFilePath.slice(targetPath.length).replace(/^[\\/]+/, "");
        state.currentFilePath = suffix ? joinFsPath(newPath, suffix) : newPath;
        if (!isSamePath(previousCurrentPath, state.currentFilePath)) {
          moveTableLayoutStorage(previousCurrentPath, state.currentFilePath);
        }
        if (isTxt()) localStorage.setItem(modeKey(state.currentFilePath), readUiMode());
        setBaseForCurrentDocument();
        addRecentFile(state.currentFilePath);
      }
      for (const root of roots) {
        root.expanded = new Set([...root.expanded].map(key =>
          isPathInside(targetPath, key) ? normalizeCompare(newPath) + key.slice(normalizeCompare(targetPath).length) : key));
      }
      refreshDocumentChrome();
      await refreshTree();
    } catch (error) {
      showToast("重命名失败：" + (error?.message || error), "error", 4000);
    }
  }

  async function handleTrash(targetPath) {
    const name = baseName(targetPath);
    const choice = await showChoices({
      title: "移到回收站",
      message: `确定要把“${name}”移到回收站吗？此操作可以在系统回收站中撤销。`,
      buttons: [
        { value: "delete", label: "移到回收站", danger: true },
        { value: "cancel", label: "取消" },
      ],
      cancelValue: "cancel",
    });
    if (choice !== "delete") return;
    try {
      await api.trashEntry(targetPath);
      if (state.currentFilePath && isPathInside(targetPath, state.currentFilePath)) {
        await createDocumentWithContent("", { name: "未命名.md", skipConfirm: true });
        setDirty(false);
      }
      for (const root of roots) {
        for (const key of root.expanded) {
          if (isPathInside(targetPath, key)) root.expanded.delete(key);
        }
      }
      await refreshTree();
      renderRecentFiles();
    } catch (error) {
      showToast("删除失败：" + (error?.message || error), "error", 4000);
    }
  }

  function recentItemButton(filePath) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "recent-item";
    button.title = filePath;
    const icon = document.createElement("span");
    icon.className = "tree-icon file";
    icon.dataset.kind = formats.kind(filePath);
    icon.innerHTML = ICON.file;
    const text = document.createElement("span");
    text.className = "recent-text";
    const name = document.createElement("span");
    name.className = "recent-name";
    name.textContent = baseName(filePath);
    const pathLabel = document.createElement("span");
    pathLabel.className = "recent-path";
    pathLabel.textContent = dirName(filePath);
    text.append(name, pathLabel);
    button.append(icon, text);
    button.addEventListener("click", () => openRecentFile(filePath));
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      showContextMenu(event.clientX, event.clientY, [
        { label: "打开", action: () => openRecentFile(filePath) },
        { label: "在新窗口中打开", action: () => api.newWindow(filePath).catch(() => showToast("无法打开新窗口", "error")) },
        { separator: true },
        { label: "在资源管理器中显示", action: () => api.revealEntry(filePath).catch(() => {}) },
        { label: "从最近列表移除", action: async () => {
          state.recentFiles = await api.removeRecent(filePath) || state.recentFiles.filter(item => !isSamePath(item, filePath));
          renderRecentFiles();
        } },
      ]);
    });
    return button;
  }

  function renderRecentFiles() {
    els.recentList.innerHTML = "";
    if (!state.recentFiles.length) {
      const empty = document.createElement("div");
      empty.className = "recent-empty";
      empty.textContent = "还没有最近文件。打开或保存文档后会显示在这里。";
      els.recentList.appendChild(empty);
      return;
    }
    state.recentFiles.slice(0, 8).forEach((filePath) => {
      els.recentList.appendChild(recentItemButton(filePath));
    });
  }

  /* ---------------------------------------------------------------- */
  /* Find and replace                                                 */
  /* ---------------------------------------------------------------- */

  function findRoot() {
    if (preview) return preview.content;
    if (activeKind === "text") return plain;
    if (!editor) return null;
    const mode = editor.getCurrentMode();
    if (mode === "sv") return editor.vditor.sv.element;
    if (mode === "wysiwyg") return editor.vditor.wysiwyg.element;
    return editor.vditor.ir.element;
  }

  function buildFindRegex(query, { regex = false, caseSensitive = false } = {}) {
    const source = regex ? query : escapeRegExp(query);
    return new RegExp(source, "g" + (caseSensitive ? "" : "i"));
  }

  function isNodeVisibleInRoot(node, root) {
    let element = node.parentElement;
    while (element && element !== root) {
      const style = window.getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") return false;
      element = element.parentElement;
    }
    return true;
  }

  function collectFindMatches(query, { regex = false, caseSensitive = false } = {}) {
    const root = findRoot();
    if (!root || !query) return { matches: [], rootType: null, error: false };
    let pattern;
    try {
      pattern = buildFindRegex(query, { regex, caseSensitive });
    } catch {
      return { matches: [], rootType: null, error: true };
    }

    if (root.tagName === "TEXTAREA") {
      const matches = [];
      let match;
      pattern.lastIndex = 0;
      while ((match = pattern.exec(root.value))) {
        if (!match[0]) {
          pattern.lastIndex += 1;
          continue;
        }
        matches.push({ start: match.index, end: match.index + match[0].length, text: match[0] });
      }
      return { matches, rootType: "sv", error: false };
    }

    const matches = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.length) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest(".vditor-ir__marker, .vditor-ir__marker--pre, .vditor-ir__marker--post, .vditor-wysiwyg__pre, .vditor-wysiwyg__post, .vditor-copy, script, style")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let node;
    while ((node = walker.nextNode())) {
      if (!isNodeVisibleInRoot(node, root)) continue;
      const text = node.nodeValue;
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(text))) {
        if (!match[0]) {
          pattern.lastIndex += 1;
          continue;
        }
        try {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          matches.push({ range, text: match[0] });
        } catch {
          // Ignore stale text nodes.
        }
      }
    }
    return { matches, rootType: "dom", error: false };
  }

  function findScrollContainer(node) {
    let current = node;
    while (current) {
      const style = window.getComputedStyle(current);
      if (/(auto|scroll)/.test(style.overflowY) && current.scrollHeight > current.clientHeight + 1) return current;
      current = current.parentElement;
    }
    return null;
  }

  function scrollRangeIntoView(range, root) {
    const container = findScrollContainer(root);
    if (!container) {
      const element = range.startContainer.parentElement;
      if (element) element.scrollIntoView({ block: "center", inline: "nearest" });
      return;
    }
    const rect = range.getBoundingClientRect();
    if (preview) range.startContainer.parentElement.scrollIntoView({block: "nearest", inline: "center"});
    const containerRect = container.getBoundingClientRect();
    if (rect.top < containerRect.top + 48 || rect.bottom > containerRect.bottom - 48) {
      container.scrollTop += rect.top - containerRect.top - container.clientHeight / 2;
    }
  }

  function updateFindCount() {
    if (state.find.error) {
      els.findCount.textContent = "无效正则";
      els.findInput.classList.add("invalid");
      return;
    }
    els.findInput.classList.remove("invalid");
    if (!state.find.matches.length) {
      els.findCount.textContent = "0/0";
    } else {
      els.findCount.textContent = `${state.find.current + 1}/${state.find.matches.length}`;
    }
  }

  function applyFindMatch(index, { scroll = true, forReplace = false } = {}) {
    const current = state.find.matches[index];
    if (!current) return;
    const root = findRoot();
    if (!root) return;
    if (current.range) {
      // Selecting a contenteditable range moves keyboard focus out of the find input.
      if (forReplace) {
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(current.range);
      } else {
        CSS.highlights.set("main-find", new Highlight(current.range));
      }
      if (scroll) scrollRangeIntoView(current.range, root);
    } else if (root.tagName === "TEXTAREA") {
      root.setSelectionRange(current.start, current.end);
      if (scroll) scrollTextareaToPosition(root, current.start);
    }
  }

  function resetFindResults() {
    window.clearTimeout(findRefreshTimer);
    CSS.highlights.delete("main-find");
    state.find.query = null;
    state.find.matches = [];
    state.find.current = -1;
    state.find.error = false;
    updateFindCount();
  }

  function recomputeFind({ keepCurrent = false, select = true } = {}) {
    if (!state.findOpen || (keepCurrent && !select && state.find.query === null)) return;
    if (select) CSS.highlights.delete("main-find");
    const query = els.findInput.value;
    state.find.query = query;
    state.find.caseSensitive = els.findCase.getAttribute("aria-pressed") === "true";
    state.find.regex = els.findRegex.getAttribute("aria-pressed") === "true";
    if (!query) {
      state.find.matches = [];
      state.find.current = -1;
      state.find.error = false;
      updateFindCount();
      return;
    }
    const result = collectFindMatches(query, {
      regex: state.find.regex,
      caseSensitive: state.find.caseSensitive,
    });
    state.find.matches = result.matches;
    state.find.error = result.error;
    state.find.rootType = result.rootType;
    let nextIndex = 0;
    if (keepCurrent && state.find.matches.length) {
      nextIndex = Math.min(Math.max(state.find.current, 0), state.find.matches.length - 1);
    }
    state.find.current = state.find.matches.length ? nextIndex : -1;
    updateFindCount();
    if (select && state.find.current >= 0) applyFindMatch(state.find.current);
  }

  function scheduleFindRefresh() {
    if (!state.findOpen) return;
    window.clearTimeout(findRefreshTimer);
    findRefreshTimer = window.setTimeout(() => recomputeFind({ keepCurrent: true, select: false }), 180);
  }

  function openFindBar(replace = false) {
    rightDock?.find.close();
    els.findbar.dataset.scope = "main";
    $("#find-scope").textContent = "主编辑区";
    if (preview || state.readOnly) replace = false;
    state.findOpen = true;
    els.findbar.hidden = false;
    els.replaceRow.hidden = !replace;
    els.findExpand.setAttribute("aria-pressed", String(replace));
    const selected = readEditorSelection().replace(/\s+/g, " ").trim();
    if (selected && selected.length <= 100 && document.activeElement !== els.findInput) {
      els.findInput.value = selected;
    }
    const target = replace ? els.replaceInput : els.findInput;
    target.focus();
    if (!replace) els.findInput.select();
    if (els.findInput.value.trim()) recomputeFind();
    else resetFindResults();
  }

  function closeFindBar({ focusEditor: shouldFocus = true } = {}) {
    if (rightDock?.find.active()) return rightDock.find.close();
    if (!state.findOpen && els.findbar.hidden) return;
    state.findOpen = false;
    els.findbar.hidden = true;
    resetFindResults();
    if (shouldFocus) focusEditor();
  }

  function findNext(direction) {
    if (rightDock?.find.step(direction)) return;
    if (!state.findOpen) {
      openFindBar(false);
      return;
    }
    if (!els.findInput.value.trim()) return;
    if (state.find.query !== els.findInput.value) {
      recomputeFind();
      if (direction < 0 && state.find.matches.length) {
        state.find.current = state.find.matches.length - 1;
        updateFindCount();
        applyFindMatch(state.find.current);
      }
      return;
    }
    recomputeFind({ keepCurrent: true, select: false });
    if (!state.find.matches.length) {
      CSS.highlights.delete("main-find");
      return;
    }
    let next = state.find.current + (direction < 0 ? -1 : 1);
    if (next >= state.find.matches.length) next = 0;
    if (next < 0) next = state.find.matches.length - 1;
    state.find.current = next;
    updateFindCount();
    applyFindMatch(next);
  }

  function replaceCurrentMatch() {
    if (state.readOnly) return;
    if (!els.findInput.value.trim()) return;
    recomputeFind({ keepCurrent: state.find.query === els.findInput.value, select: false });
    if (state.find.error) {
      showToast("正则表达式无效", "error");
      return;
    }
    if (!state.find.matches.length) {
      showToast("未找到匹配项", "info", 1500);
      return;
    }
    const replacement = els.replaceInput.value;
    const current = state.find.matches[state.find.current];
    const root = findRoot();
    if (!root || !current) return;
    const oldIndex = state.find.current;

    if (current.range) {
      if (!root.isContentEditable) return;
      root.focus();
      applyFindMatch(oldIndex, { scroll: false, forReplace: true });
      editor.updateValue(escapeHtml(replacement).replace(/\n/g, "<br>"));
    } else {
      root.focus();
      root.setRangeText(replacement, current.start, current.end, "select");
      root.dispatchEvent(new Event("input", { bubbles: true }));
    }
    markDirtyForProgrammaticEdit(450);
    findRefreshTimer = window.setTimeout(() => {
      recomputeFind({ keepCurrent: true, select: true });
    }, 180);
  }

  function replaceAllMatches() {
    if (state.readOnly) return;
    const query = els.findInput.value;
    if (!query) return;
    const replacement = els.replaceInput.value;
    const regex = els.findRegex.getAttribute("aria-pressed") === "true";
    const caseSensitive = els.findCase.getAttribute("aria-pressed") === "true";
    let pattern;
    try {
      pattern = buildFindRegex(query, { regex, caseSensitive });
    } catch {
      showToast("正则表达式无效", "error");
      return;
    }
    const markdown = currentValue();
    pattern.lastIndex = 0;
    let count = 0;
    let match;
    while ((match = pattern.exec(markdown))) {
      if (!match[0]) {
        pattern.lastIndex += 1;
        continue;
      }
      count += 1;
    }
    if (!count) {
      showToast("未找到匹配项", "info", 1500);
      return;
    }
    let nextValue;
    if (regex) {
      nextValue = markdown.replace(pattern, replacement);
    } else {
      pattern.lastIndex = 0;
      nextValue = markdown.replace(pattern, () => replacement);
    }
    if (nextValue === markdown) {
      showToast("没有发生替换", "info", 1500);
      return;
    }
    setSuppressed(() => {
      if (activeKind === "text") {
        plain.value = nextValue;
        updateCursorStatus();
      } else editor.setValue(nextValue, false);
    });
    state.find.matches = [];
    state.find.current = -1;
    markDirtyForProgrammaticEdit(450);
    findRefreshTimer = window.setTimeout(() => recomputeFind({ keepCurrent: false, select: true }), 160);
    showToast(`已替换 ${count} 处`, "success", 1600);
  }

  /* ---------------------------------------------------------------- */
  /* Editing mode                                                     */
  /* ---------------------------------------------------------------- */

  function readUiMode() {
    if (activeKind === "text") return "plain";
    if (!editor) return "ir";
    const mode = editor.getCurrentMode();
    if (mode === "sv") return editor.vditor.options.preview.mode === "both" ? "split" : "source";
    return mode === "wysiwyg" ? "wysiwyg" : "ir";
  }

  function updateModeUI() {
    if (!editorReady || !editor) return;
    const mode = readUiMode();
    state.mode = mode;
    $$("button[data-mode]", els.modeSwitch).forEach((button) => {
      button.classList.toggle("active", button.dataset.mode === mode);
    });
    updateCursorStatus();
  }

  function triggerHiddenMode(mode) {
    const tools = editor.vditor.toolbar && editor.vditor.toolbar.elements;
    const menu = tools && tools["edit-mode"];
    if (!menu) return false;
    const button = menu.querySelector(`button[data-mode="${mode}"]`);
    if (!button) return false;
    button.click();
    return true;
  }

  async function setMode(mode) {
    if (!editorReady || !editor || preview || !editorModes.includes(mode)) return;
    if (isTxt()) {
      if (mode !== readUiMode()) displayTxt(currentValue(), mode);
      localStorage.setItem(modeKey(state.currentFilePath), mode);
      return;
    }
    if (activeKind === "markdown" && !composingIR && mode !== readUiMode()) {
      const view = captureModeSelection();
      changeVditorMode(mode);
      restoreModeSelection(view);
    }
  }

  // Map editable text runs in document order. Skip rendered copies (math, diagrams)
  // and never inject temporary cursor markers into the user's Markdown.
  function modeTextRuns(root, markdown) {
    const runs = [];
    let cursor = 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      if (node.parentElement.closest(".vditor-ir__preview, .vditor-copy, style, script")) continue;
      const text = node.data.replace(/^\u200b+/, "");
      if (!text || !text.trim()) continue;
      const start = markdown.indexOf(text, cursor);
      if (start < 0) continue;
      cursor = start + text.length;
      runs.push({ node, start, end: cursor, skip: node.length - text.length });
    }
    return runs;
  }

  function captureModeSelection() {
    const root = findRoot();
    const scroller = findScrollContainer(root) || root;
    const ratio = scroller.scrollTop / Math.max(1, scroller.scrollHeight - scroller.clientHeight);
    if (root.tagName === "TEXTAREA") {
      return { ratio, start: root.selectionStart, end: root.selectionEnd, direction: root.selectionDirection };
    }
    const selection = window.getSelection();
    if (!selection.rangeCount || !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return { ratio };
    const range = selection.getRangeAt(0);
    const runs = modeTextRuns(root, editor.getValue());
    function offset(node, index) {
      const run = runs.find(item => item.node === node);
      if (run) return run.start + Math.max(0, index - run.skip);
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      // A selection can end on the paragraph itself, after its last child.
      // Compare each endpoint independently so a multi-block range stays intact.
      const boundary = document.createRange();
      boundary.setStart(node, index);
      boundary.collapse(true);
      if (index > 0) {
        const previous = runs.findLast(item => boundary.comparePoint(item.node, item.node.length) <= 0);
        if (previous) return previous.end;
      }
      const next = runs.find(item => boundary.comparePoint(item.node, item.skip) >= 0);
      return next?.start ?? runs.at(-1)?.end;
    }
    return { ratio, start: offset(range.startContainer, range.startOffset),
      end: offset(range.endContainer, range.endOffset), direction: selection.direction };
  }

  function restoreModeSelection(view) {
    const root = findRoot();
    root.focus({ preventScroll: true });
    const scroller = findScrollContainer(root) || root;
    scroller.scrollTop = view.ratio * (scroller.scrollHeight - scroller.clientHeight);
    if (view.start == null || view.end == null) return;
    if (root.tagName === "TEXTAREA") {
      root.setSelectionRange(view.start, view.end, view.direction);
      return;
    }
    const runs = modeTextRuns(root, editor.vditor.sv.element.value);
    if (!runs.length) return;
    function point(offset) {
      const run = runs.find(item => item.start === offset) || runs.find(item => item.end >= offset) || runs.at(-1);
      return [run.node, run.skip + Math.max(0, Math.min(run.end, offset) - run.start)];
    }
    const start = point(view.start), end = point(view.end);
    const backwards = view.direction === "backward";
    window.getSelection().setBaseAndExtent(...(backwards ? end : start), ...(backwards ? start : end));
  }

  function changeVditorMode(mode) {
    const current = editor.getCurrentMode();
    const desiredPreviewMode = mode === "split" ? "both" : "editor";

    if (mode === "ir") {
      if (current !== "ir") triggerHiddenMode("ir");
      window.drawings.reset();
    } else if (current !== "sv") {
      editor.vditor.options.preview.mode = desiredPreviewMode;
      triggerHiddenMode("sv");
      if (mode === "split") {
        window.setTimeout(() => editor.renderPreview(), 30);
      }
    } else {
      editor.setPreviewMode(desiredPreviewMode);
    }

    if (mode !== "ir") {
      window.clearTimeout(findRefreshTimer);
    }
    window.setTimeout(() => {
      updateModeUI();
      applyReadOnlyMode();
      applyEditorWidth();
      clearFocusDim();
      if (state.settings.focusMode) scheduleFocusDim();
      if (state.findOpen) recomputeFind({ keepCurrent: true, select: false });
      updateCursorStatus();
      scheduleTableToolbarRefresh();
      syncTableLayouts();
    }, 80);
  }

  /* ---------------------------------------------------------------- */
  /* Insert helpers and links                                         */
  /* ---------------------------------------------------------------- */

  function afterProgrammaticInsert() {
    markDirtyForProgrammaticEdit(600);
    focusEditor();
    if (state.findOpen) scheduleFindRefresh();
  }

  function insertMathBlock() {
    if (!editor) return;
    editor.insertMD("\n\n$$\nE = mc^2\n$$\n\n");
    afterProgrammaticInsert();
  }

  function insertMermaidBlock() {
    if (!editor) return;
    if (readUiMode() === "ir") return window.drawings.create();
    editor.insertMD("\n\n```mermaid\ngraph TD\n  A[开始] --> B[结束]\n```\n\n");
    afterProgrammaticInsert();
  }

  async function insertImageFlow() {
    if (!editor) return;
    if (!state.currentFilePath) {
      const choice = await showChoices({
        title: "插入图片",
        message: "请先保存当前文档。插入的图片会复制到文档旁的 assets 文件夹，并以相对路径写入 Markdown。",
        buttons: [
          { value: "save", label: "先保存文档", primary: true },
          { value: "cancel", label: "取消" },
        ],
        cancelValue: "cancel",
      });
      if (choice !== "save") return;
      const saved = await saveDocument();
      if (!saved) return;
    }
    const sourcePath = await api.pickImage();
    if (!sourcePath) return;
    try {
      const baseDir = dirName(state.currentFilePath);
      const imported = await api.importImage(sourcePath, baseDir);
      const alt = String(imported.alt || "图片").replace(/[\[\]\r\n]/g, " ").trim() || "图片";
      const markdown = `![${alt}](${imported.relativePath})`;
      editor.insertMD("\n\n" + markdown + "\n\n");
      afterProgrammaticInsert();
      showToast("图片已复制到 assets 文件夹", "success", 1800);
    } catch (error) {
      showToast("插入图片失败：" + (error?.message || error), "error", 4500);
    }
  }

  function linkTargetFromElement(target) {
    const anchor = target.closest ? target.closest("a[href]") : null;
    if (anchor && !anchor.closest(".vditor-copy")) {
      return anchor.getAttribute("href") || anchor.href || null;
    }
    const irLink = target.closest ? target.closest('.vditor-ir__node[data-type="a"]') : null;
    if (irLink) {
      return irLink.querySelector(".vditor-ir__marker--link")?.textContent?.trim() || null;
    }
    return null;
  }

  function onEditorContextMenu(event) {
    const target = event.target;
    if (target.closest(".vditor-toolbar") || target.closest(".vditor-panel") || target.closest(".vditor-hint")) return;
    const href = linkTargetFromElement(target);
    if (href && !href.startsWith("#")) {
      event.preventDefault();
      showContextMenu(event.clientX, event.clientY, [
        { label: "在右侧打开", action: () => openLink(href) },
        { separator: true },
        {
          label: "复制链接地址",
          action: () => navigator.clipboard?.writeText(href).catch(() => {}),
        },
      ]);
      return;
    }
    const element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
    const tableCell = element?.closest?.("td, th");
    const tableContext = tableCell ? tableContextFromCell(tableCell) : null;
    if (tableContext) {
      event.preventDefault();
      showContextMenu(event.clientX, event.clientY, tableMenuItems(tableCell));
      return;
    }
    event.preventDefault();
    if (api.showEditContextMenu) api.showEditContextMenu().catch(() => {});
  }

  async function openLink(href) {
    if (!href) return;
    if (href.startsWith("#") || href.startsWith("app://")) return;
    if (rightDock) {
      rightDock.openHref(href, { basePath: state.currentFilePath });
      return;
    }
    let localPath = null;
    if (href.startsWith("doc://")) {
      localPath = docUrlToFsPath(href);
    } else if (href.startsWith("file:")) {
      localPath = pathFromDocOrFs(href);
    } else if (/^(https?:|mailto:)/i.test(href)) {
      try {
        await api.openExternal(href);
      } catch (error) {
        showToast("无法打开链接：" + (error?.message || error), "error", 4000);
      }
      return;
    } else if (/^[a-zA-Z]:[\\/]/.test(href)) {
      localPath = href;
    }

    if (localPath) {
      if (formats.kind(localPath)) {
        await openFilePath(localPath);
      } else {
        try {
          await api.openPath(localPath);
        } catch (error) {
          showToast("无法打开文件：" + (error?.message || error), "error", 4000);
        }
      }
    }
  }

  function markdownLinkTargetAtPosition(text, position) {
    if (typeof text !== "string" || position < 0) return null;
    const linkPattern = /\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;
    let match;
    while ((match = linkPattern.exec(text))) {
      if (position >= match.index && position <= match.index + match[0].length) {
        return match[1].replace(/^<|>$/g, "");
      }
    }
    const autoPattern = /<((?:https?:\/\/|mailto:)[^>]+)>/g;
    while ((match = autoPattern.exec(text))) {
      if (position >= match.index && position <= match.index + match[0].length) return match[1];
    }
    return null;
  }

  function markdownLinkTargetAtPoint(clientX, clientY) {
    const source = els.editor.querySelector(".vditor-sv");
    if (!source) return null;
    let node = null;
    let offset = 0;
    if (document.caretRangeFromPoint) {
      const range = document.caretRangeFromPoint(clientX, clientY);
      if (range) {
        node = range.startContainer;
        offset = range.startOffset;
      }
    } else if (document.caretPositionFromPoint) {
      const position = document.caretPositionFromPoint(clientX, clientY);
      if (position) {
        node = position.offsetNode;
        offset = position.offset;
      }
    }
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const line = node.parentElement?.closest(".cm-line, .vditor-sv__line, pre, .vditor-sv") || node.parentElement;
    if (!line) return null;
    let position = 0;
    let current = null;
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    while ((current = walker.nextNode())) {
      if (current === node) {
        position += offset;
        break;
      }
      position += current.nodeValue.length;
    }
    if (current !== node) return null;
    return markdownLinkTargetAtPosition(line.textContent || "", position);
  }

  function jumpToFragment(href, pane) {
    let fragment = href.slice(1);
    try { fragment = decodeURIComponent(fragment); } catch { /* Literal % in a title. */ }
    const normalize = text => text.trim().normalize("NFC").toLowerCase();
    const key = normalize(fragment);
    const source = pane.matches("textarea.vditor-sv");
    const scroll = node => node.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    if (!key) {
      if (source) pane.scrollTop = 0;
      else scroll(pane.querySelector(".vditor-reset")?.firstElementChild || pane.firstElementChild || pane);
      return;
    }
    if (!source) {
      const explicit = pane.querySelector("#" + CSS.escape(fragment) + ", a[name=" + CSS.escape(fragment) + "]");
      if (explicit) return scroll(explicit);
    }

    // Vditor generates different heading IDs in IR and split preview.
    const headings = source ? parseHeadings(pane.value) :
      Array.from(pane.querySelectorAll("h1,h2,h3,h4,h5,h6"), node => {
        const copy = node.cloneNode(true);
        copy.querySelectorAll(".vditor-ir__marker, .vditor-anchor").forEach(marker => marker.remove());
        return { node, text: copy.textContent };
      });
    const used = new Set();
    for (const heading of headings) {
      const title = normalize(heading.text);
      const base = title.replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "").replace(/\s+/g, "-");
      let slug = base;
      for (let i = 1; used.has(slug); i++) slug = base + "-" + i;
      used.add(slug);
      if (key !== title && key !== slug && key !== title.replace(/\s+/g, "-")) continue;
      if (!source) return scroll(heading.node);
      pane.focus();
      pane.setSelectionRange(heading.start, heading.start);
      scrollTextareaToPosition(pane, heading.start);
      updateCursorStatus();
      return;
    }
    showToast("未找到文档内锚点：" + href, "info", 2500);
  }

  function onEditorClick(event) {
    if (event.button !== undefined && event.button !== 0 && event.type === "click") return;
    const modified = event.ctrlKey || event.metaKey || event.altKey;
    const isMiddle = event.type === "auxclick" && event.button === 1;
    const pane = event.target.closest(".vditor-preview, .vditor-ir, .vditor-wysiwyg");
    const editingMarker = !modified && event.target.closest(".vditor-ir__marker");
    if (pane && event.button === 0 && !editingMarker && !event.target.closest(".vditor-panel, .vditor-toolbar")) {
      const href = linkTargetFromElement(event.target);
      if (href?.startsWith("#")) {
        event.preventDefault();
        event.stopPropagation();
        jumpToFragment(href, pane);
        return;
      }
    }
    const anchor = event.target.closest ? event.target.closest("a") : null;
    if (!anchor) {
      const irLink = event.target.closest ? event.target.closest('.vditor-ir__node[data-type="a"]') : null;
      if (irLink) {
        if (!modified && !isMiddle) return;
        const href = irLink.querySelector(".vditor-ir__marker--link")?.textContent?.trim();
        if (href) {
          event.preventDefault();
          event.stopPropagation();
          openLink(href);
        }
        return;
      }
      const sourceEditor = event.target.closest ? event.target.closest("textarea.vditor-sv") : null;
      if (sourceEditor) {
        if (!modified && !isMiddle) return;
        const target = markdownLinkTargetAtPosition(sourceEditor.value, sourceEditor.selectionStart);
        if (target) {
          event.preventDefault();
          event.stopPropagation();
          if (target.startsWith("#")) jumpToFragment(target, sourceEditor);
          else openLink(target);
        }
        return;
      }
      if ((modified || isMiddle) && readUiMode() === "source") {
        const target = markdownLinkTargetAtPoint(event.clientX, event.clientY);
        if (target) {
          event.preventDefault();
          event.stopPropagation();
          openLink(target);
        }
      }
      return;
    }
    if (anchor.closest(".vditor-toolbar") || anchor.closest(".vditor-panel")) return;
    if (!modified && !isMiddle) {
      if (anchor.closest(".vditor-preview")) event.preventDefault();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const href = anchor.getAttribute("href");
    if (!href || href.startsWith("#")) return;
    openLink(anchor.href || href);
  }

  /* ---------------------------------------------------------------- */
  /* Export                                                           */
  /* ---------------------------------------------------------------- */

  async function waitForArticleReady(container) {
    const started = Date.now();
    while (Date.now() - started < 9000) {
      const mermaids = Array.from(container.querySelectorAll(".language-mermaid, .mermaid"));
      const unprocessed = mermaids.filter((node) => node.getAttribute("data-processed") !== "true");
      if (!unprocessed.length) break;
      await sleep(100);
    }
    await sleep(250);
  }

  async function renderArticleHtml() {
    const markdown = currentValue();
    const spec = themeSpec();
    const container = document.createElement("div");
    container.className = "vditor-reset";
    container.style.cssText = "position:absolute;left:-100000px;top:0;width:900px;visibility:hidden;pointer-events:none;";
    document.body.appendChild(container);
    try {
      await Vditor.preview(container, markdown, {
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
        math: {
          engine: "KaTeX",
          inlineDigit: true,
        },
        markdown: { ...MARKDOWN_CONFIG },
        plantuml: { renderer: window.drawings.localPlant },
        render: { media: { enable: false } },
        anchor: 0,
      });
      await waitForArticleReady(container);
      // The preview's code copy buttons are editor chrome, not document content.
      container.querySelectorAll(".vditor-copy").forEach((node) => node.remove());
      return container.innerHTML;
    } finally {
      container.remove();
    }
  }

  async function exportDocument(kind, { targetPath = null, silent = false } = {}) {
    if (activeKind !== "markdown") return false;
    if (!editor || state.busyExport) return { canceled: true };
    state.busyExport = true;
    try {
      if (!silent) showToast(kind === "pdf" ? "正在生成 PDF…" : "正在生成 HTML…", "info", 1800);
      const html = await renderArticleHtml();
      const baseDir = state.currentFilePath ? dirName(state.currentFilePath) : state.rootFolder || "";
      const title = docTitleName();
      let defaultPath;
      if (state.currentFilePath) {
        defaultPath = replaceExtension(state.currentFilePath, "." + kind);
      } else if (state.rootFolder) {
        defaultPath = joinFsPath(state.rootFolder, title + "." + kind);
      }
      const args = {
        html,
        baseDir,
        title,
        theme: state.settings.theme,
        defaultPath,
      };
      if (targetPath) args.targetPath = targetPath;
      const result = kind === "pdf" ? await api.exportPdf(args) : await api.exportHtml(args);
      if (result && !result.canceled) {
        if (!silent) showToast("已导出 " + baseName(result.path), "success", 2400);
      }
      return result || { canceled: true };
    } catch (error) {
      console.error(error);
      showToast("导出失败：" + (error?.message || error), "error", 6000);
      return { canceled: false, error: String(error) };
    } finally {
      state.busyExport = false;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Settings modal                                                   */
  /* ---------------------------------------------------------------- */

  function syncSettingsModal() {
    updateSettingsControls();
  }

  function openSettings() {
    if (els.settingsModal.hidden) rightDock?.suspendWebViews?.();
    syncSettingsModal();
    els.settingsModal.hidden = false;
  }

  function closeSettings() {
    if (els.settingsModal.hidden) return;
    els.settingsModal.hidden = true;
    rightDock?.resumeWebViews?.();
    focusEditor();
  }

  /* ---------------------------------------------------------------- */
  /* Commands                                                         */
  /* ---------------------------------------------------------------- */

  function triggerToolbar(name) {
    if (!editor) return;
    const tools = editor.vditor.toolbar && editor.vditor.toolbar.elements;
    const tool = tools && tools[name];
    if (!tool) return;
    const button = tool.querySelector("button");
    if (button) button.click();
  }

  async function handleCommand(payload) {
    if (!payload || !payload.command) return;
    if ($("#update-dialog").open) return;
    const { command } = payload;
    if (command.startsWith("mode-")) return setMode(command.slice(5));
    if (activeKind !== "markdown" && /^(export-|toggle-focus|toggle-typewriter)/.test(command)) return;
    if (preview && ["save", "save-as", "replace", "redo", "undo"].includes(command)) return;
    if (state.readOnly && ["save", "save-as", "replace", "redo", "undo", "insert-image", "insert-math", "insert-mermaid"].includes(command)) return;
    const value = payload.payload;
    const active = document.activeElement;
    const activeIsInput = active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA") && !els.editor.contains(active);

    switch (command) {
      case "new":
        await newDocument();
        break;
      case "new-window":
        await api.newWindow().catch(() => showToast("无法打开新窗口", "error"));
        break;
      case "open":
        await openFileDialog();
        break;
      case "open-folder":
        await openFolderDialog();
        break;
      case "save":
        await saveDocument();
        break;
      case "save-as":
        await saveDocument({ saveAs: true });
        break;
      case "save-and-close":
        if (await saveDocument({ silent: true, forClose: true })) await api.forceClose();
        break;
      case "export-html":
        await exportDocument("html");
        break;
      case "export-pdf":
        await exportDocument("pdf");
        break;
      case "open-recent":
        if (value) await openRecentFile(value);
        break;
      case "undo":
      case "redo":
        if (activeIsInput) {
          document.execCommand(command);
        } else {
          triggerToolbar(command);
          scheduleEditorSync(0);
        }
        break;
      case "find":
        if (!rightDock?.find.open()) openFindBar(false);
        break;
      case "replace":
        if (!rightDock?.find.focused()) openFindBar(true);
        break;
      case "find-next":
        findNext(1);
        break;
      case "find-prev":
        findNext(-1);
        break;
      case "toggle-sidebar":
        toggleSidebar();
        break;
      case "toggle-rightdock":
        rightDock?.toggle();
        break;
      case "toggle-focus":
        applyFocusMode(!state.settings.focusMode);
        break;
      case "toggle-typewriter":
        applyTypewriterMode(!state.settings.typewriterMode);
        break;
      case "theme":
        if (value) applyTheme(value);
        break;
      case "settings":
        openSettings();
        break;
      case "welcome":
        await newDocument({ welcome: true });
        break;
      case "shortcuts":
        showShortcuts();
        break;
      case "check-updates":
        window.checkAppUpdates?.();
        break;
      case "about":
        showAbout();
        break;
      default:
        break;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Event wiring                                                     */
  /* ---------------------------------------------------------------- */

  function bindEditorWidthControls() {
    for (const [edge, side] of [[els.editorWidthLeft, "left"], [els.editorWidthRight, "right"]]) {
      if (!edge) continue;
      edge.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || event.isPrimary === false) return;
        const ctx = editorWidthSurface();
        if (!ctx) return;
        const maxWidth = Math.max(0, ctx.available - 2 * BODY_WIDTH_MARGIN);
        const startEffective = Math.min(clampEditorWidth(state.settings.editorWidth), maxWidth);
        editorWidthDrag = { edge, side, startX: event.clientX, startEffective };
        els.editorWidthControls.classList.add("dragging");
        document.body.classList.add("resizing-editor-width");
        edge.setPointerCapture(event.pointerId);
        event.preventDefault();
      });
      edge.addEventListener("pointermove", (event) => {
        const drag = editorWidthDrag;
        if (!drag || drag.edge !== edge || !edge.hasPointerCapture(event.pointerId)) return;
        const ctx = editorWidthSurface();
        if (!ctx) return;
        const delta = drag.side === "right"
          ? event.clientX - drag.startX
          : drag.startX - event.clientX;
        const maxWidth = Math.max(0, ctx.available - 2 * BODY_WIDTH_MARGIN);
        const minWidth = Math.min(BODY_WIDTH_MIN, maxWidth);
        const next = Math.min(maxWidth, Math.max(minWidth, drag.startEffective + delta * 2));
        state.settings.editorWidth = clampEditorWidth(next);
        applyEditorWidth();
        els.outEditorWidth.textContent = state.settings.editorWidth + "px";
        els.setEditorWidth.value = String(state.settings.editorWidth);
      });
      const finish = (event) => {
        const drag = editorWidthDrag;
        if (!drag || drag.edge !== edge) return;
        editorWidthDrag = null;
        els.editorWidthControls.classList.remove("dragging");
        document.body.classList.remove("resizing-editor-width");
        try {
          if (edge.hasPointerCapture(event.pointerId)) edge.releasePointerCapture(event.pointerId);
        } catch {
          // Pointer capture may already be gone.
        }
        api.updateSettings({ editorWidth: clampEditorWidth(state.settings.editorWidth) }).catch(() => {});
      };
      edge.addEventListener("pointerup", finish);
      edge.addEventListener("pointercancel", finish);
      edge.addEventListener("dblclick", () => {
        state.settings.editorWidth = BODY_WIDTH_DEFAULT;
        applyEditorWidth();
        updateSettingsControls();
        api.updateSettings({ editorWidth: BODY_WIDTH_DEFAULT }).catch(() => {});
      });
    }
  }

  function bindSplitter(grip, horizontal) {
    const property = horizontal ? "--sidebar-width" : "--tree-height";
    const unit = horizontal ? "px" : "%";
    const saved = Number(localStorage.getItem(property));
    // Store whole pixels for the sidebar and two decimals for the percentage
    // height. Pointer positions and layout boxes are fractional, so keeping the
    // raw floats made the persisted value differ from the rendered width.
    const normalize = value => horizontal ? Math.round(value) : Math.round(value * 100) / 100;
    const apply = value => {
      const normalized = normalize(value);
      els.sidebar.style.setProperty(property, normalized + unit);
      return normalized;
    };
    if (Number.isFinite(saved) && saved > 0) {
      const normalized = apply(saved);
      if (normalized !== saved) localStorage.setItem(property, String(normalized));
    }

    let offset;
    grip.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary) return;
      const rect = grip.getBoundingClientRect();
      offset = horizontal ? els.sidebar.getBoundingClientRect().right - event.clientX
        : event.clientY - rect.top;
      grip.setPointerCapture(event.pointerId);
      document.body.style.setProperty("--drag-cursor", getComputedStyle(grip).cursor);
      document.body.classList.add("resizing");
    });
    function resizeToPointer(event) {
      if (!grip.hasPointerCapture(event.pointerId)) return;
      if (horizontal) {
        const width = event.clientX + offset - els.sidebar.getBoundingClientRect().left;
        apply(Math.min(innerWidth * 0.45, Math.max(180, width)));
        window.requestAnimationFrame(() => applyEditorWidth());
      } else {
        const panel = els.filesPanel.getBoundingClientRect();
        const height = event.clientY - offset - panel.top;
        apply(100 * Math.max(0, Math.min(panel.height, height)) / panel.height);
      }
    }
    grip.addEventListener("pointermove", resizeToPointer);
    // Chromium can coalesce the last move before a quick release.
    grip.addEventListener("pointerup", resizeToPointer);
    grip.addEventListener("lostpointercapture", () => {
      document.body.classList.remove("resizing");
      const value = horizontal ? els.sidebar.getBoundingClientRect().width
        : 100 * (grip.getBoundingClientRect().top - els.filesPanel.getBoundingClientRect().top)
          / els.filesPanel.clientHeight;
      if (value > 0) {
        const normalized = apply(value);
        localStorage.setItem(property, String(normalized));
        if (horizontal) applyEditorWidth();
      }
    });
    grip.addEventListener("dblclick", () => {
      els.sidebar.style.removeProperty(property);
      localStorage.removeItem(property);
      if (horizontal) applyEditorWidth();
    });
  }

  function bindEvents() {
    bindEditorWidthControls();
    bindSplitter($("#width-grip"), true);
    bindSplitter($("#height-grip"), false);
    els.sidebarToggle.addEventListener("click", () => toggleSidebar());
    els.btnRightDock?.addEventListener("click", () => rightDock?.toggle());
    els.btnOpen.addEventListener("click", () => openFileDialog());
    els.btnSave.addEventListener("click", () => saveDocument());
    els.btnSettings.addEventListener("click", () => openSettings());
    els.btnChooseFolder.addEventListener("click", () => openFolderDialog());
    bindWorkspaceActions();
    els.tabFiles.addEventListener("click", () => setSidebarTab("files"));
    els.tabOutline.addEventListener("click", () => setSidebarTab("outline"));
    els.btnClearRecent.addEventListener("click", async () => {
      await api.clearRecent();
      state.recentFiles = [];
      renderRecentFiles();
    });

    els.btnExport.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = els.exportMenu.hidden;
      els.exportMenu.hidden = !willOpen;
      els.btnExport.setAttribute("aria-expanded", String(willOpen));
    });
    $$("*[data-export]", els.exportMenu).forEach((button) => {
      button.addEventListener("click", () => {
        hideExportMenu();
        exportDocument(button.dataset.export);
      });
    });
    document.addEventListener("mousedown", (event) => {
      if (!els.exportMenu.hidden && !event.target.closest(".menu-anchor")) hideExportMenu();
      if (!els.contextMenu.hidden && !els.contextMenu.contains(event.target)) hideContextMenu();
    });

    // Vditor history can replace the IR DOM without an immediate input event.
    const afterHistory = () => {
      if (!composingIR && !state.readOnly && !state.suppressDepth && activeKind === "markdown") {
        window.setTimeout(syncEditorState, 0);
      }
    };
    els.editor.addEventListener("keydown", event => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.isComposing &&
          ["z", "y"].includes(event.key.toLowerCase())) afterHistory();
    }, true);
    els.editor.addEventListener("click", event => {
      if (event.target.closest('[data-type="undo"], [data-type="redo"]')) afterHistory();
    }, true);

    els.modeSwitch.addEventListener("mousedown", event => {
      if (event.button === 0 && event.target.closest("button[data-mode]")) event.preventDefault();
    });
    els.modeSwitch.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-mode]");
      if (button) setMode(button.dataset.mode);
    });
    els.btnFocus.addEventListener("click", () => applyFocusMode(!state.settings.focusMode));
    els.btnTypewriter.addEventListener("click", () => applyTypewriterMode(!state.settings.typewriterMode));
    els.btnTheme.addEventListener("click", () => {
      const order = ["light", "dark", "sepia"];
      const next = order[(order.indexOf(state.settings.theme) + 1) % order.length];
      applyTheme(next);
      const labels = { light: "浅色主题", dark: "深色主题", sepia: "护眼主题" };
      showToast(labels[next], "info", 1200);
    });

    els.fileTree.addEventListener("click", async (event) => {
      const row = event.target.closest(".tree-row");
      if (!row) return;
      const node = row.closest(".tree-node");
      if (!node) return;
      if (node.dataset.dir === "true") {
        await toggleDirectoryNode(node);
      } else {
        await openFilePath(node.dataset.path);
      }
    });
    els.fileTree.addEventListener("contextmenu", (event) => {
      const row = event.target.closest(".tree-row");
      if (!row) return;
      const node = row.closest(".tree-node");
      if (!node) return;
      event.preventDefault();
      const targetPath = node.dataset.path;
      const isDir = node.dataset.dir === "true";
      const root = node.workspace;
      const items = [];
      if (isDir) {
        items.push({ label: "新建 Markdown 或纯文本文件", action: () => handleNewFile(targetPath, root) });
        items.push({ label: "新建文件夹", action: () => handleNewFolder(targetPath, root) });
        items.push({ separator: true });
      } else {
        items.push({ label: "打开", action: () => openFilePath(targetPath) });
        items.push({ label: "在新窗口中打开", action: () => api.newWindow(targetPath).catch(() => showToast("无法打开新窗口", "error")) });
        items.push({ label: "使用系统默认程序打开", action: () => openExternally(targetPath) });
        items.push({ separator: true });
      }
      const copy = { label: "复制完整路径", action: async () => {
        try { await navigator.clipboard.writeText(targetPath); }
        catch { showToast("无法复制路径", "error"); }
      }};
      if (root.node === node) {
        items.push({ label: "设置工作区别名", action: () => editAlias(root) });
        items.push({ label: "刷新工作区", action: () => loadBranch(node) });
        items.push({ label: "折叠所有子目录", action: () => {
          root.expanded.clear();
          if (node.classList.contains("expanded")) root.expanded.add(normalizeCompare(root.path));
          loadBranch(node);
        }});
        items.push(copy, { label: "在资源管理器中打开", action: () => openExternally(targetPath) });
        items.push({ separator: true }, { label: "从工作区移除", action: () => removeRoot(node) });
      } else {
        items.push({ label: "重命名", action: () => handleRename(targetPath) }, copy);
        items.push({ label: "在资源管理器中显示", action: () => api.revealEntry(targetPath).catch(() => {}) });
        items.push({ separator: true });
        items.push({ label: "移到回收站", action: () => handleTrash(targetPath), danger: true });
      }
      showContextMenu(event.clientX, event.clientY, items);
    });

    els.outlineList.addEventListener("click", (event) => {
      const button = event.target.closest(".outline-item");
      if (!button) return;
      jumpToHeading(Number(button.dataset.headingIndex));
    });

    els.findInput.addEventListener("input", () => {
      if (rightDock?.find.active()) return rightDock.find.refresh();
      resetFindResults();
    });
    els.findInput.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        findNext(event.shiftKey ? -1 : 1);
      } else if (event.key === "Escape") {
        event.preventDefault();
        closeFindBar();
      }
    });
    els.replaceInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        replaceCurrentMatch();
      } else if (event.key === "Escape") {
        event.preventDefault();
        closeFindBar();
      }
    });
    els.findNext.addEventListener("click", () => findNext(1));
    els.findPrev.addEventListener("click", () => findNext(-1));
    els.findClose.addEventListener("click", () => closeFindBar());
    els.findCase.addEventListener("click", () => {
      els.findCase.setAttribute("aria-pressed", els.findCase.getAttribute("aria-pressed") === "true" ? "false" : "true");
      recomputeFind({ keepCurrent: false, select: true });
    });
    els.findRegex.addEventListener("click", () => {
      els.findRegex.setAttribute("aria-pressed", els.findRegex.getAttribute("aria-pressed") === "true" ? "false" : "true");
      recomputeFind({ keepCurrent: false, select: true });
    });
    els.findExpand.addEventListener("click", () => {
      const willOpen = els.replaceRow.hidden;
      els.replaceRow.hidden = !willOpen;
      els.findExpand.setAttribute("aria-pressed", String(willOpen));
      if (willOpen) {
        els.replaceInput.focus();
        els.replaceInput.select();
      }
    });
    els.replaceOne.addEventListener("click", resolveReplaceClick);
    els.replaceAll.addEventListener("click", replaceAllMatches);

    els.settingsCloseX.addEventListener("click", closeSettings);
    els.settingsDone.addEventListener("click", closeSettings);
    els.settingsModal.addEventListener("mousedown", (event) => {
      if (event.target === els.settingsModal) closeSettings();
    });
    els.themeChoices.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-theme-choice]");
      if (!button) return;
      applyTheme(button.dataset.themeChoice);
      updateSettingsControls();
    });
    els.setFontSize.addEventListener("input", () => {
      state.settings.fontSize = Number(els.setFontSize.value);
      els.outFontSize.textContent = state.settings.fontSize + "px";
      applyTypography({ persist: false });
    });
    els.setFontSize.addEventListener("change", () => applyTypography());
    els.setEditorWidth.addEventListener("input", () => {
      state.settings.editorWidth = clampEditorWidth(Number(els.setEditorWidth.value));
      els.outEditorWidth.textContent = state.settings.editorWidth + "px";
      applyEditorWidth();
    });
    els.setEditorWidth.addEventListener("change", () => {
      state.settings.editorWidth = clampEditorWidth(Number(els.setEditorWidth.value));
      applyEditorWidth();
      api.updateSettings({ editorWidth: state.settings.editorWidth }).catch(() => {});
    });
    els.setAutosave.addEventListener("change", () => {
      state.settings.autoSave = els.setAutosave.checked;
      api.updateSettings({ autoSave: state.settings.autoSave }).catch(() => {});
    });
    els.setFocus.addEventListener("change", () => {
      applyFocusMode(els.setFocus.checked);
    });
    els.setTypewriter.addEventListener("change", () => {
      applyTypewriterMode(els.setTypewriter.checked);
    });
    els.settingsReset.addEventListener("click", () => {
      state.settings = { ...DEFAULT_SETTINGS };
      applyAllSettings({ persist: true });
      updateSettingsControls();
    });
    els.settingsModal.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSettings();
      }
    });

    document.addEventListener("contextmenu", (event) => {
      if (event.defaultPrevented) return;
      if (!els.contextMenu.hidden && !els.contextMenu.contains(event.target)) hideContextMenu();
    });
    document.addEventListener("selectionchange", () => {
      if (state.settings.focusMode) scheduleFocusDim();
      updateCursorStatus();
      scheduleTableToolbarRefresh();
    });
    window.addEventListener("resize", () => {
      if (!editor) return;
      applyEditorWidth();
      if (state.findOpen) recomputeFind({ keepCurrent: true, select: false });
      scheduleTableToolbarRefresh();
    });
    window.addEventListener("keyup", (event) => {
      if (event.key === "F8" || event.key === "F9" || event.key.startsWith("F")) return;
      window.setTimeout(updateModeUI, 0);
    });
    window.addEventListener("focus", () => {
      if (state.findOpen) scheduleFindRefresh();
    });

    // Renderer-side fallback for the most important accelerators. Native menus
    // consume these keys in normal use; this also keeps them working in embedded
    // webviews and automated UI tests where menu accelerators are not delivered.
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.defaultPrevented || event.repeat || event.isComposing || composingIR || event.keyCode === 229) return;
        if (activeDialog || !els.settingsModal.hidden || $("#update-dialog").open) return;
        const ctrl = event.ctrlKey || event.metaKey;
        const alt = event.altKey;
        const shift = event.shiftKey;
        const key = String(event.key || "").toLowerCase();
        let command = null;

        if (ctrl && !alt) {
          if (shift) {
            if (key === "n") command = "new-window";
            else if (key === "o") command = "open-folder";
            else if (key === "s") command = "save-as";
            else if (key === "e") command = "export-html";
            else if (key === "l") command = "toggle-sidebar";
            else if (key === "b") command = "toggle-rightdock";
          } else {
            if (key === "n") command = "new";
            else if (key === "o") command = "open";
            else if (key === "s") command = "save";
            else if (key === "f") command = "find";
            else if (key === "h") command = "replace";
            else if (key === ",") command = "settings";
          }
        } else if (ctrl && alt && !shift) {
          if (key === "1") command = "mode-ir";
          else if (key === "2") command = "mode-source";
          else if (key === "3") command = "mode-split";
          else if (key === "p") command = "export-pdf";
        } else if (!ctrl && !alt) {
          if (shift && key === "f3") command = "find-prev";
          else if (!shift && key === "f3") command = "find-next";
          else if (!shift && key === "f8") command = "toggle-focus";
          else if (!shift && key === "f9") command = "toggle-typewriter";
        }

        if (command) {
          event.preventDefault();
          event.stopPropagation();
          handleCommand({ command });
        }
      },
      true
    );

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || $("#update-dialog").open) return;
      if (!els.contextMenu.hidden) {
        hideContextMenu();
        return;
      }
      if (!els.exportMenu.hidden) {
        hideExportMenu();
        return;
      }
      if (!els.settingsModal.hidden) {
        closeSettings();
        return;
      }
      if (activeDialog) return;
      if (!els.findbar.hidden) {
        closeFindBar();
      }
    });
  }

  // The replace-one button can be used while the find input still has focus; this
  // wrapper keeps the source selection intact and avoids a second implementation.
  async function resolveReplaceClick() {
    replaceCurrentMatch();
  }

  /* ---------------------------------------------------------------- */
  /* Auto save and startup                                            */
  /* ---------------------------------------------------------------- */

  function startAutoSave() {
    window.setInterval(async () => {
      if (composingIR || preview || state.readOnly || !state.settings.autoSave) return;
      if (!state.currentFilePath || !state.dirty || state.saving) return;
      await saveDocument({ silent: true });
    }, 20000);
  }

  async function init() {
    bindEvents();
    api.onCommand(handleCommand);
    api.onRecentChanged((files) => {
      state.recentFiles = Array.isArray(files) ? files : [];
      renderRecentFiles();
    });
    api.onWorkspacesChanged((workspaces) => applySharedWorkspaces(workspaces));
    api.onSettingsChanged((partial) => applySharedSettings(partial));
    api.onFileSaved((filePath) => refreshReadOnlyDocument(filePath));
    api.onSaveRequest(async ({ id }) => {
      let ok = false;
      try {
        ok = await saveDocument({ silent: true });
      } catch {
        ok = false;
      }
      api.respondSaveRequest(id, ok);
    });

    let info = {};
    try {
      info = await api.getInitialState();
    } catch (error) {
      console.error(error);
    }
    state.initialInfo = info;
    state.isPrimaryWindow = !!info.isPrimaryWindow;
    state.recentFiles = Array.isArray(info.recentFiles) ? info.recentFiles : [];
    state.settings = { ...DEFAULT_SETTINGS, ...(info.settings || {}) };
    state.version = info.version || "0.6.0";

    document.documentElement.dataset.theme = state.settings.theme;
    applyTypography({ persist: false });
    applyAllSettings({ persist: false });
    syncSettingsModal();
    renderRecentFiles();
    setSidebarTab("files");
    initEditor();
    initRightDock();
    startAutoSave();

    if (info.isTest) {
      window.__appTest = {
        getState: () => ({
          currentFilePath: state.currentFilePath,
          dirty: state.dirty,
          mode: state.mode,
          kind: activeKind,
          dirtyState: state.dirty,
          readOnly: state.readOnly,
          isPrimaryWindow: state.isPrimaryWindow,
          settings: { ...state.settings },
          lineCount: editor ? currentValue().split("\n").length : 0,
          markdown: editor ? currentValue() : "",
          savedContent: state.savedContent,
          headings: state.headings.map((item) => ({ ...item })),
          htmlReady: !!editor,
        }),
        openFile: (filePath) => openFilePath(filePath, { skipConfirm: true, silent: true }),
        openFolder: (folder) => openFolder(folder, { silent: true }),
        save: (saveAs = false) => saveDocument({ saveAs, silent: true }),
        newDocument: (options = {}) => newDocument(options),
        setMode,
        setTheme: (theme) => applyTheme(theme),
        exportDocument: (kind, targetPath) => exportDocument(kind, { targetPath, silent: true }),
        renderArticleHtml,
        openFind: (replace = false) => openFindBar(replace),
        findNext,
        rightDock: {
          toggle: (force) => rightDock?.toggle(force),
          setVisible: (visible) => rightDock?.setVisible(visible),
          isVisible: () => !!rightDock?.isVisible(),
          openFile: (filePath) => rightDock?.openFile(filePath),
          openProject: (folder) => rightDock?.openProject(folder),
          openWeb: (url) => rightDock?.openWeb(url),
          openHref: (href, basePath) => rightDock?.openHref(href, { basePath }),
          closeTab: (id) => rightDock?.closeTab(id),
          getTabs: () => rightDock?.getTabs() || [],
          getActiveTab: () => rightDock?.getActiveTab() || null,
          classifyFile: (filePath) => rightDock?.__classifyFile(filePath),
          normalizeAddress: (value) => rightDock?.__normalizeAddress(value),
        },
      };
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
