"use strict";

const { contextBridge, ipcRenderer, webFrame } = require("electron");

window.addEventListener("keydown", (event) => {
  if (!event.ctrlKey || event.altKey || event.metaKey) return;
  const increase = ["+", "="].includes(event.key) || event.code === "NumpadAdd";
  const decrease = event.key === "-" || event.code === "NumpadSubtract";
  if (!increase && !decrease) return;

  event.preventDefault();
  event.stopImmediatePropagation();
  const next = webFrame.getZoomLevel() + (increase ? 0.5 : -0.5);
  webFrame.setZoomLevel(Math.max(-3, Math.min(4, next)));
}, true);

const api = {
  plantuml: source => ipcRenderer.invoke("diagram:plantuml", source),
  updateCommand: command => ipcRenderer.invoke("update:command", command),
  onUpdateProgress: callback => ipcRenderer.on("update:bytes", (_event, bytes) => callback(bytes)),
  getInitialState: () => ipcRenderer.invoke("app:get-initial-state"),
  updateState: (dirty, filePath) => ipcRenderer.send("state:update", { dirty, filePath }),
  forceClose: () => ipcRenderer.invoke("app:force-close"),
  setWorkspaces: (folders) => ipcRenderer.invoke("app:set-workspaces", folders),
  setNativeTheme: (theme) => ipcRenderer.invoke("app:set-native-theme", theme),
  updateSettings: (settings) => ipcRenderer.invoke("settings:update", settings),

  openFileDialog: () => ipcRenderer.invoke("dialog:open-file"),
  openFolderDialog: () => ipcRenderer.invoke("dialog:open-folder"),
  openProjectDialog: () => ipcRenderer.invoke("dialog:open-project"),
  saveFileDialog: (options) => ipcRenderer.invoke("dialog:save-file", options),
  pickImage: () => ipcRenderer.invoke("dialog:pick-image"),

  readFile: (filePath) => ipcRenderer.invoke("file:read", filePath),
  readPreviewFile: (filePath) => ipcRenderer.invoke("preview:read-file", filePath),
  openFile: (filePath) => ipcRenderer.invoke("file:open", filePath),
  releaseFile: (filePath) => ipcRenderer.invoke("file:release", filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke("file:write", { path: filePath, content }),
  newWindow: (filePath) => ipcRenderer.invoke("window:new", filePath ? { file: filePath } : {}),

  readDir: (dirPath) => ipcRenderer.invoke("fs:read-dir", dirPath),
  readProjectDir: (dirPath) => ipcRenderer.invoke("fs:read-project-dir", dirPath),
  pathKind: (targetPath) => ipcRenderer.invoke("fs:path-kind", targetPath),
  createFile: (parent, name, content) =>
    ipcRenderer.invoke("fs:create-file", { parent, name, content }),
  createFolder: (parent, name) => ipcRenderer.invoke("fs:create-folder", { parent, name }),
  renameEntry: (targetPath, name) => ipcRenderer.invoke("fs:rename", { path: targetPath, name }),
  trashEntry: (targetPath) => ipcRenderer.invoke("fs:trash", targetPath),
  revealEntry: (targetPath) => ipcRenderer.invoke("fs:reveal", targetPath),

  importImage: (sourcePath, targetDir) =>
    ipcRenderer.invoke("image:import", { sourcePath, targetDir }),
  openPath: (targetPath) => ipcRenderer.invoke("shell:open-path", targetPath),
  openExternal: (url) => ipcRenderer.invoke("shell:open-external", url),

  addRecent: (filePath) => ipcRenderer.invoke("recent:add", filePath),
  removeRecent: (filePath) => ipcRenderer.invoke("recent:remove", filePath),
  clearRecent: () => ipcRenderer.invoke("recent:clear"),
  listRecent: () => ipcRenderer.invoke("recent:list"),

  exportHtml: (options) => ipcRenderer.invoke("export:html", options),
  exportPdf: (options) => ipcRenderer.invoke("export:pdf", options),
  showEditContextMenu: () => ipcRenderer.invoke("menu:edit-context"),

  rightBrowser: {
    find: (tabId, text, direction) => ipcRenderer.invoke("rightbrowser:find", { tabId, text, direction }),
    create: (tabId, url) => ipcRenderer.invoke("rightbrowser:create", { tabId, url }),
    show: (tabId, bounds) => ipcRenderer.invoke("rightbrowser:show", { tabId, bounds }),
    hide: (tabId) => ipcRenderer.invoke("rightbrowser:hide", { tabId }),
    navigate: (tabId, url) => ipcRenderer.invoke("rightbrowser:navigate", { tabId, url }),
    action: (tabId, action) => ipcRenderer.invoke("rightbrowser:action", { tabId, action }),
    state: (tabId) => ipcRenderer.invoke("rightbrowser:state", { tabId }),
    close: (tabId) => ipcRenderer.invoke("rightbrowser:close", { tabId }),
  },

  onCommand: (callback) => {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on("app:command", listener);
    return () => ipcRenderer.removeListener("app:command", listener);
  },
  onRecentChanged: (callback) => {
    const listener = (_event, recentFiles) => callback(recentFiles);
    ipcRenderer.on("recent:changed", listener);
    return () => ipcRenderer.removeListener("recent:changed", listener);
  },
  onWorkspacesChanged: (callback) => {
    const listener = (_event, workspaces) => callback(workspaces);
    ipcRenderer.on("workspaces:changed", listener);
    return () => ipcRenderer.removeListener("workspaces:changed", listener);
  },
  onSettingsChanged: (callback) => {
    const listener = (_event, settings) => callback(settings);
    ipcRenderer.on("settings:changed", listener);
    return () => ipcRenderer.removeListener("settings:changed", listener);
  },
  onFileSaved: (callback) => {
    const listener = (_event, filePath) => callback(filePath);
    ipcRenderer.on("file:saved", listener);
    return () => ipcRenderer.removeListener("file:saved", listener);
  },
  onSaveRequest: (callback) => {
    const listener = (_event, request) => callback(request);
    ipcRenderer.on("app:save-request", listener);
    return () => ipcRenderer.removeListener("app:save-request", listener);
  },
  onRightBrowserEvent: (callback) => {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on("rightbrowser:event", listener);
    return () => ipcRenderer.removeListener("rightbrowser:event", listener);
  },
  respondSaveRequest: (id, ok) => ipcRenderer.send("app:save-response", { id, ok }),
};

contextBridge.exposeInMainWorld("api", api);
