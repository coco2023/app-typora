"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { BrowserWindow } = require("electron");
const core = require("./update-core");

function registerUpdates({ app, ipcMain, getInfo, reviewUnsaved, test, folder = path.dirname(process.execPath) }) {
  const current = app.getVersion();
  const root = path.dirname(folder);
  const config = path.join(app.getPath("userData"), "updates.json");
  const installed = app.isPackaged && path.basename(folder) === "current" && !test;
  const health = process.argv.find(x => /^--update-health=update-[0-9a-f]{32}$/.test(x));
  const jobName = health?.split("=")[1];
  let prefs = {}, offer, busy = false, controller, starting = true, installing = false;
  try { prefs = JSON.parse(fs.readFileSync(config, "utf8")) || {}; } catch {}
  function save() {
    fs.mkdirSync(path.dirname(config), {recursive:true});
    fs.writeFileSync(config,JSON.stringify(prefs,null,2),"utf8");
  }

  function pending() {
    const p = prefs.pending;
    return installed && /^update-[0-9a-f]{32}$/.test(p?.id) && core.newer(p.version,current)
      && fs.existsSync(path.join(root,p.id,"package.zip")) ? p : null;
  }
  function settings() {
    return { enabled:prefs.enabled !== false, last:prefs.last, current, installed, ready:!!pending() };
  }

  async function check(manual) {
    if (busy) return { state:"busy" };
    if (installing) return {state:"busy"};
    if (!manual && prefs.enabled === false) return {state:"silent"};
    if (pending()) {
      offer = pending();
      return {state:"ready", offer};
    }
    if (!manual && (!installed || !core.due(prefs))) return {state:"silent"};
    busy = true;
    try {
      prefs.lastAttempt = Date.now();
      save();
      const response = await core.request(core.latest, AbortSignal.timeout(15000));
      const release = core.release(await response.json(), current);
      prefs.last = Date.now();
      save();
      if (!release) return {state:"latest"};
      if (!manual && release.version === prefs.skip) return {state:"silent"};
      offer = release;
      return {state:"available", offer};
    } finally { busy = false; }
  }

  async function download(sender) {
    if (busy || installing || !offer || !installed || pending()) return {state:"busy"};
    const id = "update-" + randomUUID().replaceAll("-","");
    const job = path.join(root,id);
    fs.mkdirSync(job);
    busy = true;
    controller = new AbortController();
    try {
      const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(30*60*1000)]);
      const manifest = await core.download(offer,path.join(job,"package.zip"),signal,bytes => {
        if (!sender.isDestroyed()) sender.send("update:bytes",bytes);
      });
      fs.writeFileSync(path.join(job,"signature"),Buffer.from(manifest.signature,"base64"));
      prefs.pending = {...offer,id};
      save();
      return {state:"ready",offer};
    } catch (error) {
      delete prefs.pending;
      fs.rmSync(job,{recursive:true,force:true});
      if (controller.signal.aborted) return {state:"cancelled"};
      throw error;
    } finally { busy = false; controller = null; }
  }

  function hasUnexpectedDirty(sender, discard) {
    if (!discard) return getInfo(sender)?.dirty !== false;
    return BrowserWindow.getAllWindows().some(window => {
      const info = getInfo(window.webContents);
      return !!info?.dirty && !discard.has(window.webContents.id);
    });
  }

  async function restart(sender) {
    const p = pending();
    if (!p || busy || installing) return {state:"blocked"};
    installing = true;
    const job = path.join(root,p.id);
    const helper = path.join(job,"AppUpdater.exe");
    let proc;
    let review = { ok: true, discard: new Set() };
    try {
      if (reviewUnsaved) {
        review = await reviewUnsaved();
        if (!review.ok) return {state:"blocked", message:review.message || "已取消更新"};
      } else if (getInfo(sender)?.dirty !== false) {
        return {state:"blocked", message:"请先保存当前文档，再重试更新。"};
      }
      fs.copyFileSync(path.join(folder,"AppUpdater.exe"),helper);
      fs.rmSync(path.join(job,"waiting"),{force:true});
      proc = spawn(helper,[String(process.pid),p.version],{
        cwd:job, detached:true, windowsHide:true, stdio:"ignore"
      });
      let failed = false;
      proc.on("error",()=>{ failed=true; });
      proc.unref();
      for (let n=0;n<100 && !failed && proc.exitCode === null;n++) {
        await new Promise(resolve => setTimeout(resolve,100));
        if (fs.existsSync(path.join(job,"waiting"))) {
          if (hasUnexpectedDirty(sender, reviewUnsaved ? review.discard : null)) {
            proc.kill();
            return {state:"blocked", message:"检测到新的未保存修改，已取消更新。"};
          }
          delete prefs.pending;
          save();
          for (const window of BrowserWindow.getAllWindows()) {
            const info = getInfo(window.webContents);
            if (info) info.allowClose = true;
          }
          app.quit();
          return {state:"installing"};
        }
      }
      proc.kill();
      throw Error("启动更新程序失败");
    } catch (error) {
      if (proc?.pid && proc.exitCode === null) proc.kill();
      throw error;
    } finally {
      installing = false;
    }
  }

  ipcMain.handle("update:command", async (event,command) => {
    const sender = event.sender;
    if (!getInfo(sender) || event.senderFrame !== sender.mainFrame ||
        !sender.getURL().startsWith("app://local/src/renderer/index.html")) throw Error("Invalid window");
    try {
      switch (command) {
        case "ready":
          if (!starting) return settings();
          starting = false;
          if (health && installed) {
            if (!process.argv.includes("--expected-version="+current)) return app.exit(2);
            fs.writeFileSync(path.join(root,jobName,"ready"),current,{flag:"wx"});
            require("electron").BrowserWindow.fromWebContents(sender).show();
          }
          const failedJob = process.argv.find(x => /^--update-job=update-[0-9a-f]{32}$/.test(x));
          return {...settings(), rollback:process.argv.includes("--update-rolled-back"),
            updateBusy:process.argv.includes("--update-busy"),
            logFolder:failedJob ? path.join(root,failedJob.split("=")[1]) : ""};
        case "status": return settings();
        case "enable": case "disable":
          prefs.enabled = command === "enable";
          save();
          return settings();
        case "auto": return await check(false);
        case "check": return await check(true);
        case "skip":
          if (offer && !pending()) { prefs.skip = offer.version; save(); }
          return {state:"silent"};
        case "download": return await download(sender);
        case "cancel": controller?.abort(); return {state:"cancelled"};
        case "restart": return await restart(sender);
        default: throw Error("未知操作");
      }
    } catch (error) {
      console.error("Update:",error.message);
      return {state:"error", message: ["EPERM","EACCES","EROFS"].includes(error.code)
        ? "更新目录不可写，请手动下载并解压到可写目录。"
        : error.code === "ENOSPC" ? "磁盘空间不足。"
        : /签名|校验|发布包|启动更新/.test(error.message) ? error.message : "更新失败，请检查网络或稍后重试。"};
    }
  });
  app.on("before-quit",()=>controller?.abort());
  return {hidden:!!health && installed};
}

module.exports = { registerUpdates };
