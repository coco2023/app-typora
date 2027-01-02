"use strict";
const formats = require("../formats");

const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  shell,
  protocol,
  nativeTheme,
  screen,
  WebContentsView,
  session,
} = require("electron");
const fs = require("node:fs");
const fsp = fs.promises;
const path = require("node:path");
const { buildExportHtml, renderPdf } = require("./export");

const APP_NAME = "App Typora";
const APP_ID = "com.apptypora.app";
const IS_TEST = process.env.APPTYPORA_TEST === "1";
const MAX_RECENT = 12;
const MAX_OPEN_BYTES = 64 * 1024 * 1024;

if (process.env.APPTYPORA_USER_DATA) {
  app.setPath("userData", path.resolve(process.env.APPTYPORA_USER_DATA));
}
app.setName(APP_NAME);
if (process.platform === "win32") app.setAppUserModelId(APP_ID);

const APP_ROOT = app.getAppPath();
const ICON_PATH = path.join(APP_ROOT, "assets", "icon.ico");

const DEFAULT_SETTINGS = Object.freeze({
  theme: "light",
  fontSize: 16,
  editorWidth: 820,
  autoSave: false,
  focusMode: false,
  typewriterMode: false,
});

const THEMES = new Set(["light", "dark", "sepia"]);

const APP_MIME = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".bmp": "image/bmp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".eot": "application/vnd.ms-fontobject",
  ".wasm": "application/wasm",
  ".pdf": "application/pdf",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

const IGNORED_DIR_NAMES = new Set([
  "node_modules",
  ".git",
  ".svn",
  ".hg",
  ".obsidian",
  ".idea",
  ".vscode",
  "Thumbs.db",
  ".DS_Store",
]);

const useSingleInstanceLock = !IS_TEST || process.env.APPTYPORA_TEST_INSTANCE_LOCK === "1";
const hasSingleInstanceLock = !useSingleInstanceLock || app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) app.quit();

/* ------------------------------------------------------------------ */
/* Persistent state                                                    */
/* ------------------------------------------------------------------ */

const userDataDir = app.getPath("userData");
const stateFilePath = path.join(userDataDir, "state.json");

function sanitizeSettings(input, base) {
  const output = { ...base };
  if (!input || typeof input !== "object") return output;
  if (THEMES.has(input.theme)) output.theme = input.theme;
  if (Number.isFinite(input.fontSize)) {
    output.fontSize = Math.min(22, Math.max(13, Math.round(input.fontSize)));
  }
  if (Number.isFinite(input.editorWidth)) {
    output.editorWidth = Math.min(4000, Math.max(480, Math.round(input.editorWidth)));
  }
  for (const key of ["autoSave", "focusMode", "typewriterMode"]) {
    if (typeof input[key] === "boolean") output[key] = input[key];
  }
  return output;
}

function normalizeWorkspaces(items) {
  const seen = new Set();
  const roots = [];
  for (const item of items) {
    if (typeof item?.path !== "string" || !path.isAbsolute(item.path)) continue;
    const folder = path.resolve(item.path);
    const key = folder.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    roots.push({ path: folder, alias: typeof item.alias === "string" ? item.alias.trim() : "" });
  }
  return roots;
}

function loadState() {
  let parsed = {};
  try {
    parsed = JSON.parse(fs.readFileSync(stateFilePath, "utf8"));
  } catch {
    parsed = {};
  }
  return {
    settings: sanitizeSettings(parsed.settings, DEFAULT_SETTINGS),
    recentFiles: Array.isArray(parsed.recentFiles)
      ? parsed.recentFiles.filter((item) => typeof item === "string")
      : [],
    workspaces: normalizeWorkspaces(Array.isArray(parsed.workspaces)
      ? parsed.workspaces : [{ path: parsed.lastFolder }]),
  };
}

let store = loadState();

function persistState() {
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(stateFilePath, JSON.stringify(store, null, 2), "utf8");
  } catch (error) {
    console.error("Failed to persist state:", error);
  }
}

function broadcastRecent() {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send("recent:changed", store.recentFiles);
  }
}

function broadcast(channel, payload, exceptWebContentsId = null) {
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.isDestroyed()) continue;
    if (exceptWebContentsId !== null && window.webContents.id === exceptWebContentsId) continue;
    window.webContents.send(channel, payload);
  }
}

function broadcastWorkspaces(exceptWebContentsId = null) {
  broadcast("workspaces:changed", store.workspaces, exceptWebContentsId);
}

function broadcastSettings(settings, exceptWebContentsId = null) {
  broadcast("settings:changed", settings, exceptWebContentsId);
}

function broadcastFileSaved(filePath, exceptWebContentsId = null) {
  broadcast("file:saved", filePath, exceptWebContentsId);
}

function addRecent(filePath) {
  const absolute = path.resolve(filePath);
  store.recentFiles = [absolute, ...store.recentFiles.filter((item) => item !== absolute)].slice(0, MAX_RECENT);
  persistState();
  broadcastRecent();
  rebuildAppMenu();
  return store.recentFiles;
}

function removeRecent(filePath) {
  const absolute = path.resolve(filePath);
  store.recentFiles = store.recentFiles.filter((item) => item !== absolute);
  persistState();
  broadcastRecent();
  rebuildAppMenu();
  return store.recentFiles;
}

/* ------------------------------------------------------------------ */
/* Local protocols: app:// (bundle) and doc:// (user's local files)     */
/* ------------------------------------------------------------------ */

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
  {
    scheme: "doc",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function mimeFor(filePath) {
  return APP_MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

async function respondWithFile(filePath) {
  if (!filePath) return new Response("Not found", { status: 404 });
  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) return new Response("Not found", { status: 404 });
    const data = await fsp.readFile(filePath);
    return new Response(data, {
      status: 200,
      headers: {
        "Content-Type": mimeFor(filePath),
        "Cache-Control": "no-cache",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

function pathFromAppUrl(urlString) {
  try {
    const url = new URL(urlString);
    if (url.protocol !== "app:" || url.hostname !== "local") return null;
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    const resolved = path.resolve(APP_ROOT, relative);
    const rootWithSep = APP_ROOT.endsWith(path.sep) ? APP_ROOT : APP_ROOT + path.sep;
    if (resolved !== APP_ROOT && !resolved.startsWith(rootWithSep)) return null;
    return resolved;
  } catch {
    return null;
  }
}

function pathFromDocUrl(urlString) {
  try {
    const url = new URL(urlString);
    if (url.protocol !== "doc:" || url.hostname !== "local") return null;
    let escaped = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    escaped = escaped.replace(/\//g, path.sep);
    if (!/^[a-zA-Z]:[\\/]/.test(escaped) && !escaped.startsWith("\\\\")) return null;
    return path.normalize(escaped);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Window and close handling                                           */
/* ------------------------------------------------------------------ */

let mainWindow = null;
let updates;
let allowQuit = false;
let quitPreparation = null;
const windowInfo = new Map();
const editLocks = new Map();
const pendingSaveRequests = new Map();
let saveRequestCounter = 0;
const RIGHT_BROWSER_PARTITION = "persist:rightdock-browser";
let rightBrowserSession = null;

function browserUserAgent() {
  return String(app.userAgentFallback || "")
    .replace(/\s+Electron\/[^\s]+/i, "")
    .replace(/\s+AppTypora\/[^\s]+/i, "");
}

function isAllowedBrowserUrl(urlString) {
  if (urlString === "about:blank") return true;
  try {
    return ["http:", "https:"].includes(new URL(urlString).protocol);
  } catch {
    return false;
  }
}

function getRightBrowserSession() {
  if (rightBrowserSession) return rightBrowserSession;
  rightBrowserSession = session.fromPartition(RIGHT_BROWSER_PARTITION);
  rightBrowserSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  rightBrowserSession.setPermissionCheckHandler(() => false);
  return rightBrowserSession;
}

function rightBrowserState(entry) {
  const webContents = entry.view.webContents;
  const history = webContents.navigationHistory;
  return {
    url: webContents.getURL(),
    title: webContents.getTitle(),
    loading: webContents.isLoading(),
    canGoBack: !!history?.canGoBack?.(),
    canGoForward: !!history?.canGoForward?.(),
  };
}

function sendRightBrowserEvent(entry, payload) {
  const owner = BrowserWindow.fromId(entry.windowId);
  if (!owner || owner.isDestroyed()) return;
  owner.webContents.send("rightbrowser:event", { tabId: entry.tabId, ...payload });
}

function detachRightBrowser(entry) {
  if (!entry?.attached) return;
  entry.attached = false;
  const owner = BrowserWindow.fromId(entry.windowId);
  if (!owner || owner.isDestroyed()) return;
  try {
    owner.contentView.removeChildView(entry.view);
  } catch {
    // The owner window may already be closing.
  }
}

function destroyRightBrowser(entry) {
  if (!entry) return;
  detachRightBrowser(entry);
  try {
    entry.view.webContents.close();
  } catch {
    // Ignore views that have already been destroyed.
  }
}

function getRightBrowserEntry(event, tabId) {
  const info = windowInfo.get(event.sender.id);
  if (!info) return null;
  return info.rightBrowsers?.get(String(tabId)) || null;
}

function createRightBrowserEntry(window, info, tabId, initialUrl) {
  getRightBrowserSession();
  const view = new WebContentsView({
    webPreferences: {
      partition: RIGHT_BROWSER_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  const entry = {
    tabId,
    view,
    attached: false,
    windowId: window.id,
    ownerWebContentsId: window.webContents.id,
  };
  info.rightBrowsers.set(tabId, entry);
  view.webContents.setUserAgent(browserUserAgent());
  const emitState = () => sendRightBrowserEvent(entry, { type: "state", state: rightBrowserState(entry) });
  const restrictNavigation = (event, url) => {
    if (!isAllowedBrowserUrl(url)) event.preventDefault();
  };
  // Native views receive their own pointer events outside the renderer DOM.
  let pointerInside = false;
  view.webContents.on("before-mouse-event", (_, mouse) => {
    if (mouse.type === "mouseLeave") pointerInside = false;
    else if (!pointerInside || mouse.type === "mouseDown") {
      pointerInside = true;
      sendRightBrowserEvent(entry, { type: "pointer" });
    }
  });
  view.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || input.alt || input.shift || !(input.control || input.meta) || input.key.toLowerCase() !== "f") return;
    event.preventDefault();
    window.webContents.focus();
    window.webContents.send("app:command", { command: "find" });
  });
  view.webContents.on("found-in-page", (_, result) => {
    if (entry.findId === result.requestId) sendRightBrowserEvent(entry, {
      type: "find-result", current: result.activeMatchOrdinal, total: result.matches
    });
  });
  view.webContents.on("page-title-updated", emitState);
  view.webContents.on("did-start-loading", emitState);
  view.webContents.on("did-stop-loading", emitState);
  view.webContents.on("did-navigate", emitState);
  view.webContents.on("did-navigate-in-page", (_event, _url, isMainFrame) => {
    if (isMainFrame) emitState();
  });
  view.webContents.on("page-favicon-updated", (_event, favicons) => {
    sendRightBrowserEvent(entry, {
      type: "state",
      state: { ...rightBrowserState(entry), favicon: favicons?.[0] || null },
    });
  });
  view.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    sendRightBrowserEvent(entry, {
      type: "error",
      message: errorDescription || "网页加载失败",
      url: validatedURL,
    });
  });
  view.webContents.on("render-process-gone", () => {
    sendRightBrowserEvent(entry, { type: "error", message: "网页进程已退出" });
  });
  view.webContents.on("will-navigate", restrictNavigation);
  view.webContents.on("will-redirect", restrictNavigation);
  view.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedBrowserUrl(url)) sendRightBrowserEvent(entry, { type: "new-window", url });
    return { action: "deny" };
  });
  view.webContents.loadURL(initialUrl).catch(() => {});
  return entry;
}

function pathKey(filePath) {
  return path.resolve(String(filePath || "")).toLowerCase();
}

function claimEditLock(filePath, owner) {
  const key = pathKey(filePath);
  const current = editLocks.get(key);
  if (current !== undefined && current !== owner) return false;
  editLocks.set(key, owner);
  return true;
}

function releaseEditLock(filePath, owner) {
  const key = pathKey(filePath);
  if (editLocks.get(key) === owner) editLocks.delete(key);
}

function releaseWindowLocks(owner, keepFilePath = null) {
  const keepKey = keepFilePath ? pathKey(keepFilePath) : null;
  for (const [key, id] of Array.from(editLocks)) {
    if (id === owner && key !== keepKey) editLocks.delete(key);
  }
}

function transferLocksUnder(oldPath, newPath) {
  const oldKey = pathKey(oldPath);
  const newKey = pathKey(newPath);
  const moved = [];
  for (const [key, owner] of Array.from(editLocks)) {
    if (key === oldKey || key.startsWith(oldKey + path.sep)) {
      editLocks.delete(key);
      moved.push([newKey + key.slice(oldKey.length), owner]);
    }
  }
  for (const [key, owner] of moved) editLocks.set(key, owner);
}

function releaseLocksUnder(targetPath) {
  const key = pathKey(targetPath);
  for (const existing of Array.from(editLocks.keys())) {
    if (existing === key || existing.startsWith(key + path.sep)) editLocks.delete(existing);
  }
}

function getMainInfo() {
  return mainWindow ? windowInfo.get(mainWindow.webContents.id) || null : null;
}

function sendCommand(command, payload) {
  const target = BrowserWindow.getFocusedWindow() || mainWindow || BrowserWindow.getAllWindows()[0];
  if (!target || target.isDestroyed()) return;
  target.webContents.send("app:command", { command, payload });
}

function requestWindowSave(window) {
  if (!window || window.isDestroyed()) return Promise.resolve(false);
  const webContentsId = window.webContents.id;
  return new Promise((resolve) => {
    const id = "save-" + (++saveRequestCounter) + "-" + Date.now();
    const timer = setTimeout(() => {
      const request = pendingSaveRequests.get(id);
      if (!request) return;
      pendingSaveRequests.delete(id);
      resolve(false);
    }, 120000);
    pendingSaveRequests.set(id, { senderId: webContentsId, resolve, timer });
    window.webContents.send("app:save-request", { id });
  });
}

function resolveSaveRequestsForWindow(webContentsId, ok = false) {
  for (const [id, request] of Array.from(pendingSaveRequests)) {
    if (request.senderId !== webContentsId) continue;
    clearTimeout(request.timer);
    pendingSaveRequests.delete(id);
    request.resolve(ok);
  }
}

async function reviewUnsavedWindows() {
  const windows = BrowserWindow.getAllWindows().filter(window => !window.isDestroyed());
  const decisions = [];
  for (const window of windows) {
    const info = windowInfo.get(window.webContents.id);
    if (!info?.dirty) continue;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
    let result;
    try {
      result = await dialog.showMessageBox(window, {
        type: "question",
        buttons: ["保存", "不保存", "取消"],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
        title: APP_NAME,
        message: "是否保存对文档的更改？",
        detail: `继续前需要处理“${info.filePath ? path.basename(info.filePath) : "未命名文档"}”。`,
      });
    } catch {
      return { ok: false, discard: new Set(), message: "无法显示保存提示" };
    }
    if (result.response === 2) return { ok: false, discard: new Set(), message: "已取消" };
    if (window.isDestroyed()) continue;
    decisions.push({
      window,
      id: window.webContents.id,
      action: result.response === 0 ? "save" : "discard",
    });
  }
  for (const decision of decisions) {
    if (decision.action !== "save" || decision.window.isDestroyed()) continue;
    const saved = await requestWindowSave(decision.window);
    if (!saved) return { ok: false, discard: new Set(), message: "保存失败，已取消" };
  }
  return {
    ok: true,
    discard: new Set(decisions.filter(item => item.action === "discard").map(item => item.id)),
  };
}

function parseLaunchPaths(args) {
  let file = null;
  let folder = null;
  const filtered = args.filter((arg) => {
    if (!arg || arg.startsWith("-")) return false;
    try {
      return path.resolve(arg) !== path.resolve(APP_ROOT);
    } catch {
      return true;
    }
  });

  for (const arg of filtered) {
    try {
      const resolved = path.resolve(arg);
      const stat = fs.statSync(resolved);
      if (stat.isDirectory() && !folder) folder = resolved;
      else if (stat.isFile() && !file) file = resolved;
    } catch {
      // Ignore arguments that are not existing files.
    }
  }
  return { file, folder };
}

function parseInitialArguments() {
  const result = parseLaunchPaths(process.argv.slice(1));
  if (process.env.APPTYPORA_TEST_FOLDER) result.folder = path.resolve(process.env.APPTYPORA_TEST_FOLDER);
  if (process.env.APPTYPORA_TEST_FILE) result.file = path.resolve(process.env.APPTYPORA_TEST_FILE);
  return result;
}

function createWindow({ file = null, folder = null, primary = false } = {}) {
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const windowWidth = Math.max(1040, Math.min(1440, workArea.width - 80));
  const windowHeight = Math.max(640, Math.min(920, workArea.height - 80));
  const window = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    minWidth: 1040,
    minHeight: 640,
    show: false,
    title: APP_NAME,
    icon: ICON_PATH,
    backgroundColor: "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
    },
  });

  mainWindow = window;
  const webContentsId = window.webContents.id;
  const info = {
    dirty: false,
    filePath: null,
    allowClose: false,
    closeDialogOpen: false,
    readOnly: false,
    initialFile: file,
    initialFolder: folder,
    primary,
    rightBrowsers: new Map(),
  };
  windowInfo.set(webContentsId, info);
  window.on("focus", () => { mainWindow = window; });

  window.once("ready-to-show", () => {
    if (!updates?.hidden && !window.isDestroyed()) window.show();
  });

  window.on("close", (event) => {
    if (info.allowClose) return;
    if (!info.dirty) return;
    event.preventDefault();
    if (info.closeDialogOpen) return;
    info.closeDialogOpen = true;

    (async () => {
      try {
        const { response } = await dialog.showMessageBox(window, {
          type: "question",
          buttons: ["保存", "不保存", "取消"],
          defaultId: 0,
          cancelId: 2,
          noLink: true,
          title: APP_NAME,
          message: "是否保存对文档的更改？",
          detail: info.filePath ? path.basename(info.filePath) : "未命名文档",
        });
        if (response === 0) {
          window.webContents.send("app:command", { command: "save-and-close" });
        } else if (response === 1) {
          info.allowClose = true;
          window.close();
        }
      } finally {
        info.closeDialogOpen = false;
      }
    })();
  });

  window.on("closed", () => {
    resolveSaveRequestsForWindow(webContentsId, false);
    releaseWindowLocks(webContentsId);
    const closedInfo = windowInfo.get(webContentsId);
    if (closedInfo?.rightBrowsers) {
      for (const entry of closedInfo.rightBrowsers.values()) destroyRightBrowser(entry);
      closedInfo.rightBrowsers.clear();
    }
    windowInfo.delete(webContentsId);
    if (mainWindow === window) mainWindow = BrowserWindow.getAllWindows()[0] || null;
  });

  window.webContents.on("render-process-gone", () => {
    releaseWindowLocks(webContentsId);
  });

  const isAllowedInPageUrl = (url) => {
    if (url.startsWith("app://local/src/renderer/index.html")) return true;
    try {
      const current = window.webContents.getURL();
      return url.startsWith("app://local/src/renderer/") && current.split("#")[0] === url.split("#")[0];
    } catch {
      return false;
    }
  };

  window.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("app://local/")) {
      if (!isAllowedInPageUrl(url)) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (url.startsWith("doc://local/")) {
      const localPath = pathFromDocUrl(url);
      if (localPath) {
        if (formats.kind(localPath)) {
          sendCommand("open-recent", localPath);
        } else {
          shell.openPath(localPath).catch(() => {});
        }
      }
      return;
    }
    try {
      const parsed = new URL(url);
      if (["http:", "https:", "mailto:"].includes(parsed.protocol)) shell.openExternal(url).catch(() => {});
    } catch {
      // Ignore malformed navigation targets.
    }
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (["http:", "https:", "mailto:"].includes(parsed.protocol)) shell.openExternal(url).catch(() => {});
    } catch {
      // Ignore malformed popup targets.
    }
    return { action: "deny" };
  });

  const target = "app://local/src/renderer/index.html" + (IS_TEST ? "?test=1" : "");
  window.loadURL(target).catch((error) => {
    console.error("Failed to load App Typora UI:", error);
    dialog.showErrorBox(APP_NAME, "应用界面加载失败：\n" + String(error && error.message ? error.message : error));
  });

  return window;
}

/* ------------------------------------------------------------------ */
/* Application menu                                                    */
/* ------------------------------------------------------------------ */

function menuSafe(value) {
  return String(value).replace(/&/g, "&&");
}

function shortenMenuText(value, max = 82) {
  const text = String(value);
  if (text.length <= max) return text;
  return text.slice(0, Math.max(10, max - 1)) + "…";
}

function recentMenuItems() {
  if (!store.recentFiles.length) {
    return [{ label: "暂无最近文件", enabled: false }];
  }
  const items = store.recentFiles.slice(0, MAX_RECENT).map((filePath) => ({
    label: menuSafe(shortenMenuText(path.basename(filePath) + "  —  " + path.dirname(filePath))),
    click: () => sendCommand("open-recent", filePath),
  }));
  items.push({ type: "separator" });
  items.push({
    label: "清除最近文件",
    click: () => {
      store.recentFiles = [];
      persistState();
      broadcastRecent();
      rebuildAppMenu();
    },
  });
  return items;
}

function rebuildAppMenu() {
  const template = [
    {
      label: "文件",
      submenu: [
        {
          label: "新建窗口",
          accelerator: "CmdOrCtrl+Shift+N",
          click: () => createWindow({ primary: false }),
        },
        { label: "新建", accelerator: "CmdOrCtrl+N", click: () => sendCommand("new") },
        { label: "打开文件…", accelerator: "CmdOrCtrl+O", click: () => sendCommand("open") },
        { label: "添加工作区…", accelerator: "CmdOrCtrl+Shift+O", click: () => sendCommand("open-folder") },
        { type: "separator" },
        { label: "保存", accelerator: "CmdOrCtrl+S", click: () => sendCommand("save") },
        { label: "另存为…", accelerator: "CmdOrCtrl+Shift+S", click: () => sendCommand("save-as") },
        { type: "separator" },
        {
          label: "导出",
          submenu: [
            {
              label: "HTML…",
              accelerator: "CmdOrCtrl+Shift+E",
              click: () => sendCommand("export-html"),
            },
            {
              label: "PDF…",
              accelerator: "CmdOrCtrl+Alt+P",
              click: () => sendCommand("export-pdf"),
            },
          ],
        },
        { type: "separator" },
        { label: "最近文件", submenu: recentMenuItems() },
        { type: "separator" },
        {
          label: "关闭窗口",
          accelerator: "CmdOrCtrl+W",
          click: () => {
            const target = BrowserWindow.getFocusedWindow() || mainWindow || BrowserWindow.getAllWindows()[0];
            if (target) target.close();
          },
        },
        { type: "separator" },
        { role: "quit", label: "退出" },
      ],
    },
    {
      label: "编辑",
      submenu: [
        { label: "撤销", accelerator: "CmdOrCtrl+Z", click: () => sendCommand("undo") },
        { label: "重做", accelerator: "CmdOrCtrl+Y", click: () => sendCommand("redo") },
        { type: "separator" },
        { role: "cut", label: "剪切" },
        { role: "copy", label: "复制" },
        { role: "paste", label: "粘贴" },
        { role: "selectAll", label: "全选" },
        { type: "separator" },
        { label: "查找…", accelerator: "CmdOrCtrl+F", click: () => sendCommand("find") },
        { label: "替换…", accelerator: "CmdOrCtrl+H", click: () => sendCommand("replace") },
        { label: "查找下一个", accelerator: "F3", click: () => sendCommand("find-next") },
        { label: "查找上一个", accelerator: "Shift+F3", click: () => sendCommand("find-prev") },
      ],
    },
    {
      label: "视图",
      submenu: [
        { label: "即时渲染", accelerator: "CmdOrCtrl+Alt+1", click: () => sendCommand("mode-ir") },
        { label: "源代码模式", accelerator: "CmdOrCtrl+Alt+2", click: () => sendCommand("mode-source") },
        { label: "分屏预览", accelerator: "CmdOrCtrl+Alt+3", click: () => sendCommand("mode-split") },
        { type: "separator" },
        {
          label: "切换侧栏",
          accelerator: "CmdOrCtrl+Shift+L",
          click: () => sendCommand("toggle-sidebar"),
        },
        {
          label: "切换右侧浏览区",
          accelerator: "CmdOrCtrl+Shift+B",
          click: () => sendCommand("toggle-rightdock"),
        },
        { label: "聚焦模式", accelerator: "F8", click: () => sendCommand("toggle-focus") },
        { label: "打字机模式", accelerator: "F9", click: () => sendCommand("toggle-typewriter") },
        { type: "separator" },
        {
          label: "主题",
          submenu: [
            { label: "浅色", click: () => sendCommand("theme", "light") },
            { label: "深色", click: () => sendCommand("theme", "dark") },
            { label: "护眼", click: () => sendCommand("theme", "sepia") },
          ],
        },
        { type: "separator" },
        {
          label: "开发者工具",
          accelerator: "CmdOrCtrl+Shift+I",
          visible: !app.isPackaged,
          click: () => {
            const target = BrowserWindow.getFocusedWindow() || mainWindow || BrowserWindow.getAllWindows()[0];
            if (target) target.webContents.toggleDevTools();
          },
        },
        { label: "设置…", accelerator: "CmdOrCtrl+,", click: () => sendCommand("settings") },
      ],
    },
    {
      label: "帮助",
      submenu: [
        { label: "欢迎示例", click: () => sendCommand("welcome") },
        { label: "键盘快捷键", click: () => sendCommand("shortcuts") },
        { type: "separator" },
        { label: "检查更新…", click: () => sendCommand("check-updates") },
        { label: "关于 App Typora", click: () => sendCommand("about") },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ------------------------------------------------------------------ */
/* File / folder helpers                                               */
/* ------------------------------------------------------------------ */

function ensureExtension(filePath, extension) {
  return path.extname(filePath) ? filePath : filePath + extension;
}

function resolveDefaultPath(candidate, fallbackName) {
  if (typeof candidate === "string" && candidate.trim()) {
    return path.isAbsolute(candidate) ? candidate : path.join(app.getPath("documents"), candidate);
  }
  return path.join(app.getPath("documents"), fallbackName);
}

function validateEntryName(name) {
  const value = String(name || "").trim();
  if (!value) throw new Error("名称不能为空");
  if (/[\\/:*?"<>|]/.test(value)) throw new Error('名称不能包含 \\ / : * ? " < > |');
  if (value === "." || value === "..") throw new Error("名称为保留字符");
  return value;
}

function friendlyFsError(error) {
  if (!error) return "操作失败";
  if (error.code === "EEXIST") return "已存在同名文件或文件夹";
  if (error.code === "ENOENT") return "文件或文件夹不存在";
  if (error.code === "EACCES" || error.code === "EPERM") return "没有权限执行此操作";
  if (error.code === "ENOTEMPTY") return "文件夹不是空的";
  return error.message || String(error);
}

async function importImage({ sourcePath, targetDir }) {
  const source = path.resolve(String(sourcePath || ""));
  const root = path.resolve(String(targetDir || ""));
  const allowed = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico", ".avif"]);
  const extension = path.extname(source).toLowerCase();
  if (!allowed.has(extension)) throw new Error("不支持的图片格式");

  const stat = await fsp.stat(source).catch(() => null);
  if (!stat || !stat.isFile()) throw new Error("找不到所选图片");

  const assetsDir = path.join(root, "assets");
  await fsp.mkdir(assetsDir, { recursive: true });

  let baseName = path.basename(source, path.extname(source)).normalize("NFKC");
  baseName = baseName
    .replace(/\s+/g, "-")
    .replace(/[\\/:*?"<>|()[\]#]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  if (!baseName) baseName = "image";

  let fileName = baseName + extension;
  let destination = path.join(assetsDir, fileName);
  let copyError = null;
  for (let index = 1; index < 1000; index++) {
    try {
      await fsp.copyFile(source, destination, fs.constants.COPYFILE_EXCL);
      copyError = null;
      break;
    } catch (error) {
      copyError = error;
      if (error.code !== "EEXIST") break;
      fileName = `${baseName}-${index}${extension}`;
      destination = path.join(assetsDir, fileName);
    }
  }
  if (copyError) throw new Error(friendlyFsError(copyError));

  return {
    relativePath: "assets/" + fileName,
    absolutePath: destination,
    alt: path.basename(source, path.extname(source)),
  };
}

async function readDocument(filePath) {
  const resolved = path.resolve(String(filePath || ""));
  const stat = await fsp.stat(resolved);
  if (!stat.isFile()) throw new Error("不是文件");
  if (stat.size > MAX_OPEN_BYTES) throw new Error("文件过大（超过 64 MB）");
  const kind = formats.kind(resolved);
  if (!kind || kind === "external") throw new Error("请使用系统默认程序打开此格式");
  const bytes = await fsp.readFile(resolved);
  if (!formats.writable(resolved)) {
    return { path: resolved, bytes: new Uint8Array(bytes) };
  }
  let content;
  try {
    content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error("文件不是有效的 UTF-8，请转换编码后再打开，原文件未修改");
  }
  if (content.includes("\0")) throw new Error("不支持二进制或 UTF-16 文本");
  return { path: resolved, content, size: stat.size, mtimeMs: stat.mtimeMs };
}

async function readPreviewFile(filePath) {
  const resolved = path.resolve(String(filePath || ""));
  const stat = await fsp.stat(resolved);
  if (!stat.isFile()) throw new Error("不是文件");
  if (stat.size > MAX_OPEN_BYTES) throw new Error("文件过大（超过 64 MB）");
  const bytes = await fsp.readFile(resolved);
  return { path: resolved, bytes: new Uint8Array(bytes), size: stat.size, mtimeMs: stat.mtimeMs };
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle("diagram:plantuml", (event, source) => {
    if (!event.senderFrame?.url.startsWith("app://local/")) throw Error("Invalid renderer");
    const root = app.isPackaged ? process.resourcesPath : path.join(APP_ROOT, "vendor");
    return require("./plantuml").enqueue(source, path.join(root, "plantuml", "plantuml.jar"));
  });
  ipcMain.handle("app:get-initial-state", (event) => {
    const info = windowInfo.get(event.sender.id) || {};
    const result = {
      settings: store.settings,
      recentFiles: store.recentFiles,
      workspaces: store.workspaces,
      initialFile: info.initialFile || null,
      initialFolder: info.initialFolder || null,
      version: app.getVersion(),
      isTest: IS_TEST,
      isPrimaryWindow: !!info.primary,
    };
    info.initialFile = null;
    info.initialFolder = null;
    return result;
  });

  ipcMain.on("app:save-response", (event, payload = {}) => {
    const request = pendingSaveRequests.get(payload.id);
    if (!request || request.senderId !== event.sender.id) return;
    clearTimeout(request.timer);
    pendingSaveRequests.delete(payload.id);
    request.resolve(!!payload.ok);
  });

  ipcMain.on("state:update", (event, payload) => {
    const info = windowInfo.get(event.sender.id);
    if (!info) return;
    if (payload && typeof payload.dirty === "boolean") info.dirty = payload.dirty;
    if (payload && (typeof payload.filePath === "string" || payload.filePath === null)) {
      const nextPath = payload.filePath ? path.resolve(payload.filePath) : null;
      const changed = (info.filePath ? pathKey(info.filePath) : null) !== (nextPath ? pathKey(nextPath) : null);
      info.filePath = nextPath;
      if (changed) releaseWindowLocks(event.sender.id, nextPath);
      info.readOnly = !!nextPath && (
        !formats.writable(nextPath) || editLocks.get(pathKey(nextPath)) !== event.sender.id
      );
    }
  });

  ipcMain.handle("window:new", (_event, payload = {}) => {
    let file = null;
    let folder = null;
    if (payload && typeof payload.file === "string") {
      const resolved = path.resolve(payload.file);
      try {
        const stat = fs.statSync(resolved);
        if (stat.isFile()) file = resolved;
      } catch {
        // Let the new window open as a blank document when the path disappears.
      }
    }
    if (payload && typeof payload.folder === "string") {
      const resolved = path.resolve(payload.folder);
      try {
        if (fs.statSync(resolved).isDirectory()) folder = resolved;
      } catch {
        // Ignore a missing initial folder.
      }
    }
    const window = createWindow({ file, folder, primary: false });
    if (window && !window.isDestroyed()) window.focus();
    return true;
  });

  ipcMain.handle("app:force-close", (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    const info = windowInfo.get(event.sender.id);
    if (info) info.allowClose = true;
    window.close();
  });

  ipcMain.handle("app:set-workspaces", (event, folders) => {
    if (!Array.isArray(folders)) throw new Error("无效的工作区列表");
    store.workspaces = normalizeWorkspaces(folders);
    persistState();
    broadcastWorkspaces(event.sender.id);
    return store.workspaces;
  });

  ipcMain.handle("app:set-native-theme", (_event, theme) => {
    if (theme === "dark") nativeTheme.themeSource = "dark";
    else if (theme === "light" || theme === "sepia") nativeTheme.themeSource = "light";
    else nativeTheme.themeSource = "system";
  });

  ipcMain.handle("settings:update", (event, partial) => {
    const before = store.settings;
    store.settings = sanitizeSettings(partial, store.settings);
    persistState();
    const changed = {};
    for (const key of ["theme", "fontSize", "autoSave", "focusMode", "typewriterMode"]) {
      if (store.settings[key] !== before[key]) changed[key] = store.settings[key];
    }
    if (Object.keys(changed).length) broadcastSettings(changed, event.sender.id);
    return store.settings;
  });

  ipcMain.handle("dialog:open-file", async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(window, {
      title: "打开文档",
      properties: ["openFile"],
      filters: [
        { name: "支持的文档", extensions: formats.extensions },
        { name: "所有文件", extensions: ["*"] },
      ],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("dialog:open-folder", async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(window, {
      title: "添加工作区",
      properties: ["openDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("dialog:save-file", async (event, options = {}) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showSaveDialog(window, {
      title: options.title || "保存 Markdown 文件",
      defaultPath: resolveDefaultPath(options.defaultPath, "未命名.md"),
      filters: [
        ...(formats.kind(options.defaultPath) === "text" ? [{ name: "纯文本", extensions: [formats.extension(options.defaultPath)] }] : []),
        { name: "Markdown 文件", extensions: formats.groups.markdown },
        { name: "文本文件", extensions: ["txt"] },
        { name: "所有文件", extensions: ["*"] },
      ],
    });
    return result.canceled ? null : result.filePath;
  });

  ipcMain.handle("dialog:pick-image", async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(window, {
      title: "选择图片",
      properties: ["openFile"],
      filters: [
        { name: "图片", extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "avif"] },
      ],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("file:read", async (_event, filePath) => readDocument(filePath));
  ipcMain.handle("preview:read-file", async (_event, filePath) => readPreviewFile(filePath));

  ipcMain.handle("file:open", async (event, filePath) => {
    const document = await readDocument(filePath);
    const resolved = document.path;
    const writable = formats.writable(resolved);
    let editable = false;
    let acquired = false;
    if (writable) {
      const hadLock = editLocks.get(pathKey(resolved)) === event.sender.id;
      editable = claimEditLock(resolved, event.sender.id);
      acquired = editable && !hadLock;
    }
    return { ...document, editable, acquired };
  });

  ipcMain.handle("file:release", (event, filePath) => {
    releaseEditLock(filePath, event.sender.id);
    return true;
  });

  ipcMain.handle("file:write", async (event, payload) => {
    const senderId = event.sender.id;
    const info = windowInfo.get(senderId);
    if (!info) throw new Error("窗口已关闭");
    const resolved = path.resolve(String(payload && payload.path ? payload.path : ""));
    if (!formats.writable(resolved)) throw new Error("禁止写入只读或未知格式");
    if (info.readOnly) throw new Error("当前文档为只读，无法写入");
    const key = pathKey(resolved);
    const owner = editLocks.get(key);
    if (owner !== undefined && owner !== senderId) {
      throw new Error("文件正在其他窗口中编辑，当前窗口只能只读查看");
    }
    const newlyClaimed = owner === undefined;
    if (newlyClaimed) editLocks.set(key, senderId);
    const content = payload && typeof payload.content === "string" ? payload.content : "";
    try {
      await fsp.mkdir(path.dirname(resolved), { recursive: true });
      await fsp.writeFile(resolved, content, "utf8");
    } catch (error) {
      if (newlyClaimed) editLocks.delete(key);
      throw error;
    }
    broadcastFileSaved(resolved, senderId);
    return { path: resolved, size: Buffer.byteLength(content, "utf8") };
  });

  ipcMain.handle("fs:read-dir", async (_event, dirPath) => {
    const resolved = path.resolve(String(dirPath || ""));
    const entries = await fsp.readdir(resolved, { withFileTypes: true });
    return entries
      .filter((entry) => !entry.name.startsWith(".") && !IGNORED_DIR_NAMES.has(entry.name))
      .map((entry) => {
        const fullPath = path.join(resolved, entry.name);
        return {
          name: entry.name,
          path: fullPath,
          isDirectory: entry.isDirectory(),
        };
      })
      .sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
        return a.name.localeCompare(b.name, "zh-CN", { numeric: true, sensitivity: "base" });
      });
  });

  ipcMain.handle("fs:read-project-dir", async (_event, dirPath) => {
    const resolved = path.resolve(String(dirPath || ""));
    const entries = await fsp.readdir(resolved, { withFileTypes: true });
    return entries
      .filter((entry) => entry.name !== ".git" && entry.name !== "node_modules")
      .map((entry) => {
        const fullPath = path.join(resolved, entry.name);
        return {
          name: entry.name,
          path: fullPath,
          isDirectory: entry.isDirectory(),
        };
      })
      .sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
        return a.name.localeCompare(b.name, "zh-CN", { numeric: true, sensitivity: "base" });
      });
  });

  ipcMain.handle("fs:path-kind", async (_event, targetPath) => {
    const resolved = path.resolve(String(targetPath || ""));
    try {
      const stat = await fsp.stat(resolved);
      return { exists: true, isFile: stat.isFile(), isDirectory: stat.isDirectory() };
    } catch {
      return { exists: false, isFile: false, isDirectory: false };
    }
  });

  ipcMain.handle("dialog:open-project", async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(window, {
      title: "打开项目文件夹",
      properties: ["openDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("rightbrowser:create", (event, payload = {}) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const info = windowInfo.get(event.sender.id);
    if (!window || !info) throw new Error("窗口不可用");
    const tabId = String(payload.tabId || "");
    if (!tabId) throw new Error("缺少网页标签标识");
    if (info.rightBrowsers.has(tabId)) {
      return { ok: true, state: rightBrowserState(info.rightBrowsers.get(tabId)) };
    }
    const url = String(payload.url || "about:blank");
    if (!isAllowedBrowserUrl(url)) throw new Error("不支持的网页地址");
    const entry = createRightBrowserEntry(window, info, tabId, url);
    return { ok: true, state: rightBrowserState(entry) };
  });

  ipcMain.handle("rightbrowser:show", (event, payload = {}) => {
    const entry = getRightBrowserEntry(event, payload.tabId);
    if (!entry) return false;
    const window = BrowserWindow.fromId(entry.windowId);
    if (!window || window.isDestroyed()) return false;
    const info = windowInfo.get(event.sender.id);
    for (const other of info?.rightBrowsers?.values() || []) {
      if (other !== entry) detachRightBrowser(other);
    }
    const zoom = window.webContents.getZoomFactor();
    const bounds = payload.bounds || {};
    const content = window.getContentBounds();
    const x = Math.max(0, Math.round((Number(bounds.x) || 0) * zoom));
    const y = Math.max(0, Math.round((Number(bounds.y) || 0) * zoom));
    const width = Math.max(0, Math.min(content.width - x, Math.round((Number(bounds.width) || 0) * zoom)));
    const height = Math.max(0, Math.min(content.height - y, Math.round((Number(bounds.height) || 0) * zoom)));
    if (width < 1 || height < 1) {
      detachRightBrowser(entry);
      return false;
    }
    entry.view.setBounds({ x, y, width, height });
    if (!entry.attached) {
      window.contentView.addChildView(entry.view);
      entry.attached = true;
    }
    if (typeof entry.view.setVisible === "function") entry.view.setVisible(true);
    return true;
  });

  ipcMain.handle("rightbrowser:hide", (event, payload = {}) => {
    const entry = getRightBrowserEntry(event, payload.tabId);
    if (entry) detachRightBrowser(entry);
    return true;
  });

  ipcMain.handle("rightbrowser:navigate", (event, payload = {}) => {
    const entry = getRightBrowserEntry(event, payload.tabId);
    if (!entry) return false;
    const url = String(payload.url || "about:blank");
    if (!isAllowedBrowserUrl(url)) throw new Error("不支持的网页地址");
    entry.view.webContents.loadURL(url).catch(() => {});
    return true;
  });

  ipcMain.handle("rightbrowser:find", (event, { tabId, text, direction }) => {
    const entry = getRightBrowserEntry(event, tabId);
    if (!entry || typeof text !== "string") return;
    const wc = entry.view.webContents;
    if (!text) {
      entry.findId = null;
      wc.stopFindInPage("clearSelection");
    } else if (entry.attached) {
      entry.findId = wc.findInPage(text, { forward: direction !== -1, findNext: !direction });
    }
  });

  ipcMain.handle("rightbrowser:action", (event, payload = {}) => {
    const entry = getRightBrowserEntry(event, payload.tabId);
    if (!entry) return false;
    const webContents = entry.view.webContents;
    const history = webContents.navigationHistory;
    const action = String(payload.action || "");
    if (action === "back" && history?.canGoBack?.()) history.goBack();
    else if (action === "forward" && history?.canGoForward?.()) history.goForward();
    else if (action === "reload") webContents.reload();
    else if (action === "stop") webContents.stop();
    else return false;
    return true;
  });

  ipcMain.handle("rightbrowser:state", (event, payload = {}) => {
    const entry = getRightBrowserEntry(event, payload.tabId);
    return entry ? rightBrowserState(entry) : null;
  });

  ipcMain.handle("rightbrowser:close", (event, payload = {}) => {
    const info = windowInfo.get(event.sender.id);
    const tabId = String(payload.tabId || "");
    const entry = info?.rightBrowsers?.get(tabId);
    if (!entry) return false;
    destroyRightBrowser(entry);
    info.rightBrowsers.delete(tabId);
    return true;
  });

  if (IS_TEST) {
    globalThis.__appTyporaTest = {
      listRightBrowsers: () => {
        const result = [];
        for (const info of windowInfo.values()) {
          for (const entry of info.rightBrowsers?.values() || []) {
            result.push({
              tabId: entry.tabId,
              ...rightBrowserState(entry),
              attached: entry.attached,
              bounds: entry.attached ? entry.view.getBounds() : null,
            });
          }
        }
        return result;
      },
      executeRightBrowser: (tabId, code) => {
        for (const info of windowInfo.values()) {
          const entry = info.rightBrowsers?.get(String(tabId));
          if (entry) return entry.view.webContents.executeJavaScript(code);
        }
        throw new Error("未找到网页标签");
      },
      rightBrowserCookies: (url) => {
        const filter = url ? { url } : {};
        return getRightBrowserSession().cookies.get(filter);
      },
    };
  }

  ipcMain.handle("fs:create-file", async (_event, payload = {}) => {
    const parent = path.resolve(String(payload.parent || ""));
    const name = validateEntryName(payload.name);
    const target = path.join(parent, name);
    try {
      if (!formats.writable(target)) throw new Error("只能新建 Markdown 或纯文本文件");
      await fsp.writeFile(target, typeof payload.content === "string" ? payload.content : "", {
        flag: "wx",
        encoding: "utf8",
      });
    } catch (error) {
      throw new Error(friendlyFsError(error));
    }
    return { path: target, name };
  });

  ipcMain.handle("fs:create-folder", async (_event, payload = {}) => {
    const parent = path.resolve(String(payload.parent || ""));
    const name = validateEntryName(payload.name);
    const target = path.join(parent, name);
    try {
      await fsp.mkdir(target, { recursive: false });
    } catch (error) {
      throw new Error(friendlyFsError(error));
    }
    return { path: target, name };
  });

  ipcMain.handle("fs:rename", async (_event, payload = {}) => {
    const source = path.resolve(String(payload.path || ""));
    const name = validateEntryName(payload.name);
    const destination = path.join(path.dirname(source), name);
    if (path.resolve(destination).toLowerCase() !== path.resolve(source).toLowerCase()) {
      try {
        const existing = await fsp.stat(destination);
        if (existing) throw new Error("已存在同名文件或文件夹");
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    try {
      await fsp.rename(source, destination);
    } catch (error) {
      throw new Error(friendlyFsError(error));
    }
    transferLocksUnder(source, destination);
    return { path: destination, name };
  });

  ipcMain.handle("fs:trash", async (_event, targetPath) => {
    const resolved = path.resolve(String(targetPath || ""));
    await shell.trashItem(resolved);
    releaseLocksUnder(resolved);
  });

  ipcMain.handle("fs:reveal", async (_event, targetPath) => {
    shell.showItemInFolder(path.resolve(String(targetPath || "")));
  });

  ipcMain.handle("shell:open-path", async (_event, targetPath) => {
    const message = await shell.openPath(path.resolve(String(targetPath || "")));
    if (message) throw new Error(message);
  });

  ipcMain.handle("shell:open-external", async (_event, urlString) => {
    let parsed;
    try {
      parsed = new URL(String(urlString || ""));
    } catch {
      throw new Error("无效的链接");
    }
    if (!["http:", "https:", "mailto:"].includes(parsed.protocol)) throw new Error("不支持的链接类型");
    await shell.openExternal(parsed.toString());
  });

  ipcMain.handle("image:import", async (_event, payload = {}) => importImage(payload));

  ipcMain.handle("recent:list", () => store.recentFiles);

  ipcMain.handle("recent:add", (_event, filePath) => addRecent(filePath));

  ipcMain.handle("recent:remove", (_event, filePath) => removeRecent(filePath));

  ipcMain.handle("recent:clear", () => {
    store.recentFiles = [];
    persistState();
    broadcastRecent();
    rebuildAppMenu();
    return store.recentFiles;
  });

  ipcMain.handle("menu:edit-context", (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    const menu = Menu.buildFromTemplate([
      { role: "cut", label: "剪切" },
      { role: "copy", label: "复制" },
      { role: "paste", label: "粘贴" },
      { type: "separator" },
      { role: "selectAll", label: "全选" },
    ]);
    menu.popup({ window });
  });

  ipcMain.handle("export:html", async (event, args = {}) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    let targetPath = args.targetPath;
    if (!targetPath) {
      const result = await dialog.showSaveDialog(window, {
        title: "导出为 HTML",
        defaultPath: resolveDefaultPath(args.defaultPath, "document.html"),
        filters: [{ name: "HTML 文件", extensions: ["html", "htm"] }],
      });
      if (result.canceled || !result.filePath) return { canceled: true };
      targetPath = result.filePath;
    }
    targetPath = ensureExtension(targetPath, ".html");
    const html = await buildExportHtml({
      html: args.html || "",
      baseDir: args.baseDir || "",
      title: args.title || "Untitled",
      theme: args.theme || "light",
      appRoot: APP_ROOT,
    });
    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    await fsp.writeFile(targetPath, html, "utf8");
    return { canceled: false, path: targetPath };
  });

  ipcMain.handle("export:pdf", async (event, args = {}) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    let targetPath = args.targetPath;
    if (!targetPath) {
      const result = await dialog.showSaveDialog(window, {
        title: "导出为 PDF",
        defaultPath: resolveDefaultPath(args.defaultPath, "document.pdf"),
        filters: [{ name: "PDF 文件", extensions: ["pdf"] }],
      });
      if (result.canceled || !result.filePath) return { canceled: true };
      targetPath = result.filePath;
    }
    targetPath = ensureExtension(targetPath, ".pdf");
    const html = await buildExportHtml({
      html: args.html || "",
      baseDir: args.baseDir || "",
      title: args.title || "Untitled",
      theme: args.theme || "light",
      appRoot: APP_ROOT,
    });
    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    await renderPdf(html, targetPath);
    return { canceled: false, path: targetPath };
  });
}

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

if (!hasSingleInstanceLock) {
  // The lock exists, so this process exits before any window is created.
} else {
  app.on("second-instance", (_event, argv) => {
    const launch = () => {
      const { file, folder } = parseLaunchPaths(argv.slice(1));
      const window = createWindow({ file, folder, primary: false });
      if (window && !window.isDestroyed()) window.focus();
    };
    if (app.isReady()) launch();
    else app.once("ready", launch);
  });

  app.on("before-quit", (event) => {
    const windows = BrowserWindow.getAllWindows();
    if (!windows.length || allowQuit) return;
    if (windows.every(window => windowInfo.get(window.webContents.id)?.allowClose)) return;
    event.preventDefault();
    if (quitPreparation) return;
    quitPreparation = (async () => {
      const result = await reviewUnsavedWindows();
      if (!result.ok) return;
      for (const window of BrowserWindow.getAllWindows()) {
        const info = windowInfo.get(window.webContents.id);
        if (info) info.allowClose = true;
      }
      allowQuit = true;
      app.quit();
    })().finally(() => { quitPreparation = null; });
  });

  app.whenReady().then(async () => {
    protocol.handle("app", (request) => respondWithFile(pathFromAppUrl(request.url)));
    protocol.handle("doc", (request) => respondWithFile(pathFromDocUrl(request.url)));
    registerIpc();
    updates = require("./updates").registerUpdates({
      app,
      ipcMain,
      test: IS_TEST,
      getInfo: sender => windowInfo.get(sender.id),
      reviewUnsaved: reviewUnsavedWindows,
    });
    rebuildAppMenu();
    const initial = parseInitialArguments();
    createWindow({ file: initial.file, folder: initial.folder, primary: true });

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow({ primary: false });
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
