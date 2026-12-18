import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {setTimeout as sleep} from "node:timers/promises";
import assert from "node:assert/strict";
import { _electron as electron } from "playwright-core";
import {compile} from "../scripts/compile-updater.mjs";
import core from "../src/main/update-core.js";
import {execFileSync} from "node:child_process";
import os from "node:os";

const version=JSON.parse(fs.readFileSync("package.json")).version;
const release=path.resolve("../../data/app-typora/release/v"+version);
const signed=JSON.parse(fs.readFileSync(path.join(release,"update.json")));
assert.ok(core.verify(signed,signed));
const old="0.0.1";
const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"typora-live-update-")));
const current=path.join(root,"current");
const profile=path.join(root,"profile");
const document=path.join(root,"example.log");
const exe=path.join(current,"AppTypora.exe");
const pkg=path.join(current,"resources/app/package.json");
const config=path.join(profile,"state.json");
let client;
try {
  fs.cpSync(path.join(release,"AppTypora-win32-x64/current"),current,{recursive:true});
  fs.writeFileSync(pkg,JSON.stringify({...JSON.parse(fs.readFileSync(pkg)),version:old}));
  compile(path.join(current,"AppUpdater.exe"),old,JSON.parse(fs.readFileSync("src/main/update-key.json")));
  fs.mkdirSync(profile);
  fs.writeFileSync(document,"original");
  fs.writeFileSync(config,JSON.stringify({settings:{theme:"dark"},workspaces:[{path:profile,alias:"demo"}]}));
  fs.writeFileSync(path.join(profile,"updates.json"),JSON.stringify({enabled:false}));
  client=await electron.launch({executablePath:exe,args:[],cwd:current,
    env:{...process.env,APPTYPORA_TEST:"0",APPTYPORA_USER_DATA:profile,APPTYPORA_TEST_FILE:document}});
  const page=await client.firstWindow();
  page.setDefaultTimeout(20000);
  await page.waitForFunction(()=>window.checkAppUpdates);
  await client.evaluate(({net}, {zip,manifest,release})=>{
    globalThis.fetch=async url=>{
      if (url.endsWith("/latest")) return {ok:true,url,json:async()=>release};
      if (url.endsWith("update.json")) return {ok:true,url,json:async()=>manifest};
      return {ok:true,url,body:(await net.fetch(zip)).body};
    };
  },{zip:pathToFileURL(path.join(release,core.archive(version))).href,manifest:signed,
      release:{tag_name:"v"+version,assets:[{name:"update.json"},{name:core.archive(version),size:signed.size}]}});
  const info=await page.evaluate(()=>window.api.updateCommand("status"));
  assert.equal(info.current,old);
  assert.ok(info.installed);
  await page.fill("#plain-text","edited");
  await page.click("#btn-settings");
  await page.click("#update-check");
  const click=label=>page.locator("#update-actions").getByText(label,{exact:true}).click();
  await click("立即更新");
  await click("稍后重启");
  await page.click("#update-check");
  await client.evaluate(({dialog})=>{
    dialog.showMessageBox=async()=>({response:2,checkboxChecked:false});
  });
  await click("立即重启");
  await page.locator("#update-actions").getByText("关闭",{exact:true}).click();
  assert.equal(fs.readFileSync(document,"utf8"),"original");
  await page.click("#update-check");
  await client.evaluate(({dialog})=>{
    dialog.showMessageBox=async()=>({response:0,checkboxChecked:false});
  });
  await click("立即重启");
  const job=fs.readdirSync(root).find(n=>n.startsWith("update-"));
  assert.ok(job);
  for(let i=0;i<350;i++){
    if (fs.existsSync(path.join(root,job,"ready"))) break;
    if (fs.existsSync(path.join(root,job,"failure.log"))) throw Error(fs.readFileSync(path.join(root,job,"failure.log"),"utf8"));
    await sleep(200);
  }
  assert.equal(fs.readFileSync(path.join(root,job,"ready"),"utf8"),version);
  assert.equal(JSON.parse(fs.readFileSync(pkg)).version,version);
  assert.ok(fs.existsSync(path.join(root,"backup-"+job,"AppTypora.exe")));
  assert.equal(fs.readFileSync(document,"utf8"),"edited");
  const settings=JSON.parse(fs.readFileSync(config));
  assert.equal(settings.workspaces[0].alias,"demo");
  assert.equal(settings.settings.theme,"dark");
  assert.ok(settings.recentFiles.includes(document));
  console.log("SIGNED PORTABLE UPGRADE PASSED",old,"->",version);
} finally {
  if(client && client.process().exitCode === null) await client.close().catch(()=>{});
  await sleep(800);
  const cleanup = "Get-Process AppTypora -ErrorAction SilentlyContinue | Where-Object { $_.Path -ieq $env:TEST_COPY_EXE -and $_.MainWindowTitle } | ForEach-Object { try { $_.CloseMainWindow() | Out-Null; $_.WaitForExit(3000) | Out-Null } catch {} }; Start-Sleep -Milliseconds 500; Get-Process AppTypora -ErrorAction SilentlyContinue | Where-Object { $_.Path -ieq $env:TEST_COPY_EXE } | ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }; exit 0";
  execFileSync("powershell.exe",["-NoProfile","-Command",cleanup],
    {windowsHide:true,env:{...process.env,TEST_COPY_EXE:fs.realpathSync.native(exe)}});
  try { fs.rmSync(root,{recursive:true,force:true,maxRetries:20,retryDelay:250}); }
  catch (error) { console.warn("Test cleanup warning:", error.message); }
}
