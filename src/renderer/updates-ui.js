"use strict";

window.initUpdates = function ({ save, dirty, busy, notify, primary = false }) {
  const $ = selector => document.querySelector(selector);
  const api = window.api;
  const dialog = $("#update-dialog");
  const actions = $("#update-actions");
  const progress = $("#update-progress");
  const detail = $("#update-detail");
  const notes = $("#update-notes");
  const title = $("#update-title");
  const enabled = $("#update-auto");
  const check = $("#update-check");
  const mb = value => (value / 1048576).toFixed(1) + " MB";
  let state, offer, waiting = false, downloading = false, installing = false;

  function status(info) {
    state = info;
    enabled.checked = info.enabled;
    $("#update-version").textContent = "v" + info.current + " · 正式版";
    $("#update-last").textContent = info.last ? "上次检查 " + new Date(info.last).toLocaleString() : "尚未成功检查";
    check.textContent = info.ready ? "重启更新" : "检查更新";
  }

  function show(heading, text, release = null) {
    title.textContent = heading;
    detail.textContent = text;
    notes.hidden = !release;
    notes.textContent = release?.notes || "本次发布未提供说明。";
    actions.replaceChildren();
    progress.hidden = true;
    if (!dialog.open) dialog.showModal();
  }

  function button(label, run, primary = false) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = primary ? "primary-btn" : "ghost-btn";
    el.textContent = label;
    el.onclick = run;
    actions.append(el);
  }

  const close = () => dialog.close();
  const link = () => api.openExternal("https://github.com/coco2023/app-typora/releases" +
    (offer ? "/tag/v" + offer.version : "")).catch(() => notify("无法打开浏览器","error"));
  function error(text) {
    show("暂时无法更新",text);
    button("查看发布页",link);
    button("关闭",close,true);
  }

  function ready() {
    show("更新已准备就绪","v" + offer.version + " 已通过签名和完整性校验。重启后将安装新版本。");
    button("稍后重启",close);
    button("立即重启",restart,true);
  }

  async function restart() {
    if (busy()) return error("正在处理文档，请稍后再试。");
    if (downloading || waiting) return;
    installing = true;
    if (dialog.open) dialog.close();
    const result = await api.updateCommand("restart");
    if (result.state !== "installing") {
      installing = false;
      error(result.message || "请先处理未保存的文档，再重试更新。");
    }
  }

  api.onUpdateProgress(bytes => {
    if (!downloading) return;
    progress.value = bytes;
    detail.textContent = Math.floor(bytes / offer.size * 100) + "% · " + mb(bytes) + " / " + mb(offer.size);
  });

  async function download() {
    downloading = true;
    show("正在下载 v" + offer.version,"正在验证发布签名…");
    progress.max = offer.size;
    progress.value = 0;
    progress.hidden = false;
    button("取消下载", () => api.updateCommand("cancel"));
    const result = await api.updateCommand("download");
    downloading = false;
    if (result.state === "cancelled") return close();
    if (result.state !== "ready") return error(result.message || "请稍后重试。");
    status(await api.updateCommand("status"));
    ready();
  }

  async function checkUpdates(manual = true) {
    if (waiting || installing || downloading || dialog.open) return;
    waiting = true;
    check.disabled = true;
    if (manual) check.textContent = "检查中…";
    try {
      const result = await api.updateCommand(manual ? "check" : "auto");
      status(await api.updateCommand("status"));
      if (result.state === "silent" || (!manual && (!state.enabled || busy()))) return;
      offer = result.offer;
      if (result.state === "ready") return ready();
      if (result.state === "available") {
        const info = "v" + state.current + " → v" + offer.version + " · " + offer.date + " · " + mb(offer.size);
        show("发现新版本",info,offer);
        button("跳过此版本", () => { api.updateCommand("skip"); close(); });
        button("稍后提醒",close);
        if (state.installed) button("立即更新", download, true);
        else button("手动下载",link,true);
      } else if (manual) {
        if (result.state === "latest") {
          show("已是最新版本","当前版本 v" + state.current + "，没有更新的正式版本。");
          button("确定",close,true);
        } else error(result.message || "请稍后重试。");
      }
    } finally { waiting = false; check.disabled = false; }
  }

  dialog.addEventListener("cancel", event => {
    if (downloading || installing) event.preventDefault();
  });
  enabled.onchange = async () => status(await api.updateCommand(enabled.checked ? "enable" : "disable"));
  check.onclick = () => checkUpdates();
  $("#update-link").onclick = link;
  $("#update-project").onclick = () => api.openExternal("https://github.com/coco2023/app-typora");
  window.checkAppUpdates = checkUpdates;
  api.updateCommand("ready").then(info => {
    status(info);
    if (info.rollback) {
      const reason = info.updateBusy
        ? "安装目录可能被占用或无法写入。请关闭其他应用窗口和使用安装目录的程序，确认写入权限后重试。"
        : "请查看更新日志，确认原因后再重试。";
      show("更新失败","当前仍在使用 v" + info.current + "。" + reason +
        (info.logFolder ? " 日志目录：" + info.logFolder : ""));
      button("知道了",close,true);
    }
    else if (info.installed && info.enabled && primary) setTimeout(() => checkUpdates(false),2500);
  });
};
