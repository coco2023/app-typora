import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import {execFileSync,spawn} from "node:child_process";
import {once} from "node:events";
import {setTimeout as sleep} from "node:timers/promises";
import { _electron as electron } from "playwright-core";
import JSZip from "jszip";
import core from "../src/main/update-core.js";
import {compile} from "../scripts/compile-updater.mjs";
import {registerUpdates} from "../src/main/updates.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(),"app-typora-updates-"));
const {publicKey,privateKey} = crypto.generateKeyPairSync("rsa",{modulusLength:2048});
const currentVersion = JSON.parse(fs.readFileSync("package.json","utf8")).version;
const [major, minor, patch] = currentVersion.split(".").map(Number);
const version = `${major}.${minor}.${patch + 1}`;
const fixture = {tag_name:"v"+version,body:"Test release",assets:[
  {name:core.archive(version),size:4},{name:"update.json"}]};
function signed(bytes) {
  const info = {version,size:bytes.length,sha256:crypto.createHash("sha256").update(bytes).digest("hex")};
  info.signature=crypto.sign("sha256",core.message(info),privateKey).toString("base64");
  return info;
}

async function logic() {
  assert.ok(core.newer("0.10.0","0.9.9"));
  for (const v of ["0.4.0","0.3.9","0.5.0-beta","bad"]) assert.ok(!core.newer(v,"0.4.0"));
  for (const flag of ["draft","prerelease"]) assert.equal(core.release({...fixture,[flag]:true},"0.4.0"),null);
  assert.throws(()=>core.release({...fixture,assets:[]},"0.4.0"));
  assert.ok(!core.due({enabled:false}));
  assert.ok(!core.due({lastAttempt:Date.now()}));
  assert.ok(core.due({lastAttempt:Date.now()-21600001}));
  const info = core.release(fixture,"0.4.0");
  const valid = signed(Buffer.from("data"));
  assert.ok(!core.verify(valid,info));
  assert.ok(!core.verify({...valid,version:"0.6.0"},info,publicKey));
  const fetcher = (body,signature=valid) => async url => new Response(url.endsWith(".json")?JSON.stringify(signature):body);
  let bytes=0;
  const run=(name,get,signal=new AbortController().signal)=>core.download(info,path.join(tmp,name),signal,n=>bytes=n,get,publicKey);
  await run("good",fetcher("data"));
  assert.equal(bytes,4);
  await assert.rejects(run("wrong",fetcher("fake")),/校验/);
  await assert.rejects(run("incomplete",fetcher("a")),/校验/);
  await assert.rejects(run("fake",fetcher("data",{...valid,signature:"bad"})),/签名/);
  await assert.rejects(run("cancelled",fetcher("data"),AbortSignal.abort()));
  let command, calls=0;
  const sender = {mainFrame:{},getURL:()=>"app://local/src/renderer/index.html"};
  const ipcMain = {handle:(_,fn)=>command=name=>fn({sender,senderFrame:sender.mainFrame},name)};
  const app = {getVersion:()=>"0.4.0",getPath:()=>tmp,isPackaged:true,on:()=>{}};
  const request=core.request;
  try {
    core.request=async()=>{calls++;return Response.json(fixture)};
    registerUpdates({app,ipcMain,getInfo:()=>({dirty:true}),folder:path.join(tmp,"current")});
    assert.equal((await command("auto")).state,"available");
    await command("skip");
    assert.equal((await command("auto")).state,"silent");
    assert.equal(calls,1);
    assert.equal((await command("check")).state,"available");
    await command("disable");
    assert.equal((await command("auto")).state,"silent");
    assert.equal((await command("restart")).state,"blocked");
    await command("enable");
    const settings=path.join(tmp,"updates.json");
    const saved=JSON.parse(fs.readFileSync(settings));
    fs.writeFileSync(settings,JSON.stringify({...saved,lastAttempt:1}));
    registerUpdates({app,ipcMain,getInfo:()=>({dirty:false}),folder:path.join(tmp,"current")});
    assert.equal((await command("auto")).state,"silent");
    assert.equal(calls,3);
  } finally { core.request=request; }
  console.log("Version, throttle, skip, cancellation, signature and integrity: OK");
}

async function native() {
  const helper=path.join(tmp,"AppUpdater.exe");
  compile(helper,"0.4.0",publicKey.export({format:"jwk"}));
  const source=path.join(tmp,"fixture.cs"), exe=path.join(tmp,"app.exe");
  fs.writeFileSync(source, [
    'using System; using System.IO; using System.Threading;',
    'class Fixture { static void Main(string[] args) {',
    'if (args.Length == 1 && args[0] == "child") { Thread.Sleep(8000); return; }',
    'if (args.Length == 3 && args[0] == "lock") { using (File.OpenRead(args[1])) Thread.Sleep(int.Parse(args[2])); return; }',
    'if (args.Length == 0) { Thread.Sleep(5000); return; }',
    'if (args[0] == "--update-rolled-back") { File.WriteAllText("restored",String.Join(" ",args)); return; }',
    'if (File.Exists("broken")) return;',
    'File.WriteAllText(Path.Combine("..",args[0].Split(\'=\')[1],"ready"), "ok");',
    'Thread.Sleep(500); }}'
  ].join("\n"));
  execFileSync(path.join(process.env.SystemRoot,"Microsoft.NET","Framework64","v4.0.30319","csc.exe"),
    ["/nologo","/target:winexe","/out:"+exe,source]);
  for (const scenario of ["success","broken","tamper","locked"]) {
    const root=path.join(tmp,scenario),current=path.join(root,"current");
    const id="update-"+crypto.randomUUID().replaceAll("-","");
    const job=path.join(root,id);
    fs.mkdirSync(job,{recursive:true});
    fs.mkdirSync(current);
    fs.writeFileSync(path.join(root,"user-note.txt"),"preserved");
    fs.writeFileSync(path.join(current,"old"),"old");
    fs.copyFileSync(exe,path.join(current,"AppTypora.exe"));
    fs.copyFileSync(helper,path.join(job,"AppUpdater.exe"));
    const zip=new JSZip();
    const dir=zip.folder("AppTypora-win32-x64/current");
    dir.file("AppTypora.exe",fs.readFileSync(exe));
    dir.file("AppUpdater.exe",fs.readFileSync(helper));
    dir.file(scenario,"test");
    const data=await zip.generateAsync({type:"nodebuffer"});
    fs.writeFileSync(path.join(job,"signature"),Buffer.from(signed(data).signature,"base64"));
    if (scenario==="tamper") data[0]^=1;
    fs.writeFileSync(path.join(job,"package.zip"),data);
    const parent=spawn(path.join(current,"AppTypora.exe"),[],{cwd:current});
    const child=scenario==="success" ? spawn(path.join(current,"AppTypora.exe"),["child"],{cwd:root}) : null;
    const locker=child || scenario==="locked" ? spawn(exe,["lock",path.join(current,"old"),child?"13000":"39000"],{cwd:root}) : null;
    const updater=spawn(path.join(job,"AppUpdater.exe"),[String(parent.pid),version],{cwd:job});
    const [code]=await once(updater,"exit");
    if (code !== (scenario==="success"?0:1)) {
      for (const file of ["wait.log","failure.log","recovery.log"]) {
        const log=path.join(job,file);
        if (fs.existsSync(log)) console.error(file+":\n"+fs.readFileSync(log,"utf8"));
      }
    }
    if (locker) {
      const trace=fs.readFileSync(path.join(job,"update.log"),"utf8");
      if (child) assert.ok(trace.includes("AppTypora PID="+child.pid),trace);
      assert.ok(trace.includes("PID="+locker.pid) && trace.includes("source=") && trace.includes("target="),trace);
      if (child) assert.equal(child.exitCode,0);
    }
    assert.equal(code,scenario==="success"?0:1,scenario);
    for(let i=0;i<50 && scenario!=="success" && !fs.existsSync(path.join(current,"restored"));i++) await sleep(100);
    assert.ok(fs.existsSync(path.join(current,scenario==="success"?"success":"restored")));
    assert.ok(fs.existsSync(path.join(scenario==="success"?path.join(root,"backup-"+id):current,"old")));
    assert.equal(fs.readFileSync(path.join(root,"user-note.txt"),"utf8"),"preserved");
    if (scenario!=="success") {
      const args=fs.readFileSync(path.join(current,"restored"),"utf8");
      assert.ok(args.includes("--update-job="+id));
      assert.equal(args.includes("--update-busy"),scenario==="locked");
    }
    if (scenario==="locked") {
      assert.match(fs.readFileSync(path.join(job,"failure.log"),"utf8"),/Move timed out/);
      assert.ok(!fs.existsSync(path.join(root,"backup-"+id)));
      if (locker.exitCode===null) await once(locker,"exit");
    }
    console.log("Native update "+scenario+": OK");
  }
}

async function ui() {
  const executablePath=process.env.APPTYPORA_TEST_EXE;
  const app=await electron.launch({
    executablePath:executablePath||path.resolve("node_modules/electron/dist/electron.exe"),
    args:[...(executablePath?[]:["."]),"--update-rolled-back","--update-busy","--update-job=update-"+"a".repeat(32)],
    env:{...process.env,APPTYPORA_TEST:"1",APPTYPORA_USER_DATA:path.join(tmp,"profile")}
  });
  try {
    const page=await app.firstWindow();
    page.setDefaultTimeout(10000);
    await page.waitForFunction(()=>window.checkAppUpdates);
    await page.waitForSelector("#update-dialog[open]");
    assert.match(await page.innerText("#update-title"),/更新失败/);
    assert.match(await page.innerText("#update-detail"),/占用/);
    assert.ok((await page.innerText("#update-detail")).includes("update-"+"a".repeat(32)));
    await page.locator("#update-actions button").last().click();
    await app.evaluate((_,release)=>{
      globalThis.fetch=async url=>({ok:true,url,json:async()=>release});
    },fixture);
    await page.click("#btn-settings");
    await page.click("#update-check");
    await page.waitForSelector("#update-dialog[open]");
    assert.match(await page.innerText("#update-detail"), new RegExp(version.replace(/\./g, "\\.")));
    await page.getByText("跳过此版本",{exact:true}).click();
    await page.click("#update-auto");
    await page.waitForFunction(async()=>!(await window.api.updateCommand("status")).enabled);
    console.log("Settings and update dialog: OK");
  } finally { await app.close(); }
}

try {
  await logic();
  await native();
  await ui();
  console.log("UPDATE TESTS PASSED");
} finally { fs.rmSync(tmp,{recursive:true,force:true,maxRetries:10,retryDelay:200}); }
