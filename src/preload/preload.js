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
  saveFileDialog: (options) => ipcRenderer.invoke("dialog:save-file", options),
  pickImage: () => ipcRenderer.invoke("dialog:pick-image"),

  readFile: (filePath) => ipcRenderer.invoke("file:read", filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke("file:write", { path: filePath, content }),

  readDir: (dirPath) => ipcRenderer.invoke("fs:read-dir", dirPath),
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
};

contextBridge.exposeInMainWorld("api", api);
