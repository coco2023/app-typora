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

const hasSingleInstanceLock = IS_TEST || app.requestSingleInstanceLock();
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
    output.editorWidth = Math.min(1100, Math.max(600, Math.round(input.editorWidth)));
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
const windowInfo = new Map();

function getMainInfo() {
  return mainWindow ? windowInfo.get(mainWindow.webContents.id) || null : null;
}

function sendCommand(command, payload) {
  const target = BrowserWindow.getFocusedWindow() || mainWindow;
  if (!target || target.isDestroyed()) return;
  target.webContents.send("app:command", { command, payload });
}

function parseInitialArguments() {
  let file = null;
  let folder = null;

  const args = process.argv.slice(1).filter((arg) => {
    if (!arg || arg.startsWith("-")) return false;
    try {
      return path.resolve(arg) !== path.resolve(APP_ROOT);
    } catch {
      return true;
    }
  });

  for (const arg of args) {
    try {
      const resolved = path.resolve(arg);
      const stat = fs.statSync(resolved);
      if (stat.isDirectory() && !folder) folder = resolved;
      else if (stat.isFile() && !file) file = resolved;
    } catch {
      // Ignore arguments that are not existing files.
    }
  }

  if (process.env.APPTYPORA_TEST_FOLDER) folder = path.resolve(process.env.APPTYPORA_TEST_FOLDER);
  if (process.env.APPTYPORA_TEST_FILE) file = path.resolve(process.env.APPTYPORA_TEST_FILE);
  return { file, folder };
}

let initialArguments = parseInitialArguments();

function createWindow() {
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
  const info = { dirty: false, filePath: null, allowClose: false, closeDialogOpen: false };
  windowInfo.set(webContentsId, info);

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
    windowInfo.delete(webContentsId);
    if (mainWindow === window) mainWindow = null;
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
            const target = BrowserWindow.getFocusedWindow() || mainWindow;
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
            const target = BrowserWindow.getFocusedWindow() || mainWindow;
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

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle("app:get-initial-state", () => {
    const result = {
      settings: store.settings,
      recentFiles: store.recentFiles,
      workspaces: store.workspaces,
      initialFile: initialArguments.file,
      initialFolder: initialArguments.folder,
      version: app.getVersion(),
      isTest: IS_TEST,
    };
    initialArguments = { file: null, folder: null };
    return result;
  });

  ipcMain.on("state:update", (event, payload) => {
    const info = windowInfo.get(event.sender.id);
    if (!info) return;
    if (payload && typeof payload.dirty === "boolean") info.dirty = payload.dirty;
    if (payload && (typeof payload.filePath === "string" || payload.filePath === null)) info.filePath = payload.filePath;
  });

  ipcMain.handle("app:force-close", (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    const info = windowInfo.get(event.sender.id);
    if (info) info.allowClose = true;
    window.close();
  });

  ipcMain.handle("app:set-workspaces", (_event, folders) => {
    if (!Array.isArray(folders)) throw new Error("无效的工作区列表");
    store.workspaces = normalizeWorkspaces(folders);
    persistState();
  });

  ipcMain.handle("app:set-native-theme", (_event, theme) => {
    if (theme === "dark") nativeTheme.themeSource = "dark";
    else if (theme === "light" || theme === "sepia") nativeTheme.themeSource = "light";
    else nativeTheme.themeSource = "system";
  });

  ipcMain.handle("settings:update", (_event, partial) => {
    store.settings = sanitizeSettings(partial, store.settings);
    persistState();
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

  ipcMain.handle("file:read", async (_event, filePath) => {
    const resolved = path.resolve(String(filePath || ""));
    const stat = await fsp.stat(resolved);
    if (!stat.isFile()) throw new Error("不是文件");
    if (stat.size > MAX_OPEN_BYTES) throw new Error("文件过大（超过 64 MB）");
    const kind = formats.kind(resolved);
    if (!kind || kind === "external") throw new Error("请使用系统默认程序打开此格式");
    const bytes = await fsp.readFile(resolved);
    let content = "";
    if (formats.writable(resolved)) {
      try {
        content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {
        throw new Error("文件不是有效的 UTF-8，请转换编码后再打开，原文件未修改");
      }
      if (content.includes("\0")) throw new Error("不支持二进制或 UTF-16 文本");
    } else {
      return { path: resolved, bytes: new Uint8Array(bytes) };
    }
    return {
      path: resolved,
      content,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
    };
  });

  ipcMain.handle("file:write", async (_event, payload) => {
    const resolved = path.resolve(String(payload && payload.path ? payload.path : ""));
    if (!formats.writable(resolved)) throw new Error("禁止写入只读或未知格式");
    const content = payload && typeof payload.content === "string" ? payload.content : "";
    await fsp.mkdir(path.dirname(resolved), { recursive: true });
    await fsp.writeFile(resolved, content, "utf8");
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
    return { path: destination, name };
  });

  ipcMain.handle("fs:trash", async (_event, targetPath) => {
    await shell.trashItem(path.resolve(String(targetPath || "")));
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
    const target = mainWindow;
    if (target) {
      if (target.isMinimized()) target.restore();
      target.show();
      target.focus();
    }

    let file = null;
    for (const arg of argv.slice(1)) {
      if (!arg || arg.startsWith("-")) continue;
      try {
        const resolved = path.resolve(arg);
        if (fs.statSync(resolved).isFile()) {
          file = resolved;
          break;
        }
      } catch {
        // Not a path; ignore.
      }
    }
    if (file) sendCommand("open-recent", file);
  });

  app.whenReady().then(async () => {
    protocol.handle("app", (request) => respondWithFile(pathFromAppUrl(request.url)));
    protocol.handle("doc", (request) => respondWithFile(pathFromDocUrl(request.url)));
    registerIpc();
    updates = require("./updates").registerUpdates({ app, ipcMain, test: IS_TEST, getInfo: sender => windowInfo.get(sender.id) });
    rebuildAppMenu();
    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
