"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { render } = require("../src/main/plantuml");
const jar = path.resolve("vendor/plantuml/plantuml.jar");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(),"draw-tests-"));

// Use files for stdio so this can also run where Windows named pipes are unavailable.
function run(exe,args,input="") {
  const files=["in","out","err"].map(name=>path.join(dir,name));
  fs.writeFileSync(files[0],input);
  const stdio=files.map((f,i)=>fs.openSync(f,i?"w":"r"));
  try {
    const result=spawnSync(exe,args,{stdio,timeout:15000,windowsHide:true});
    return {err:result.error || result.status,out:fs.readFileSync(files[1],"utf8"),stderr:fs.readFileSync(files[2],"utf8")};
  } finally { stdio.forEach(fd=>fs.closeSync(fd)); }
}
async function test() {
  require("../vendor/vditor/dist/js/lute/lute.min.js");
  const lute=Lute.New();
  const sample="graph TD\nA-->B";
  const md="~~~mermaid\n"+sample+"\n~~~\n";
  const ir=lute.Md2VditorIRDOM(md).replace("data-block",'contenteditable="false" data-block');
  assert.equal(lute.VditorIRDOM2Md(ir+'<div contenteditable="false"></div>'),md);
  assert.equal(lute.VditorIRDOM2Md(ir.replace("A--&gt;B","A--&gt;C")),md.replace("B","C"));
  const viz=await require("../vendor/vditor/dist/js/graphviz/viz.js").instance();
  assert.match(viz.renderString("digraph{a->b}",{format:"svg"}),/<svg/);
  assert.match((await render("",jar,{})).error,/安装 Java/);
  assert.match((await render("",jar+".absent")).error,/缺失或损坏/);
  const fake=async()=>({stderr:'java version "1.7.0"',out:""});
  const bin=path.join(dir,process.platform==="win32"?"java.exe":"java");
  fs.writeFileSync(bin,"");
  assert.match((await render("",jar,{PATH:dir},fake)).error,/升级至 Java 8/);
  const diagram="@startuml\nAlice -> Bob: 确认\n@enduml";
  assert.match((await render("this is invalid",jar,process.env,run)).error,/语法/);
  const result=await render(diagram,jar,process.env,run);
  assert.ok(result.svg?.includes("<svg") && result.svg.includes("Alice"),result.error);
  console.log("PASS: Markdown round trip, edit, Graphviz SVG, Java missing/old, JAR missing, syntax error and offline PlantUML SVG");
}
test().finally(()=>fs.rmSync(dir,{recursive:true,force:true}));

const View = require("../src/renderer/drawing-view");
const inline=new View();
inline.layout(500,500,1000,600);
assert.equal(inline.zoom,.5);
inline.resize(1.8,100,-50);
assert.equal((100-inline.x)/inline.zoom,200);
assert.equal((-50-inline.y)/inline.zoom,-100);
const full=new View();
full.resize(5);
full.pan(1000,800);
assert.equal(inline.zoom,1.8);
assert.equal(inline.x,-260);
full.resize(100);
assert.equal(full.zoom,16);
full.resize(.001);
assert.equal(full.zoom,.1);
full.pan(9000,-9000);
full.layout(500,500,1000,600);
assert.equal(full.x,276);
assert.equal(full.y,-256);
const bg={}, image={};
const event=(target,clientX)=>({target,clientX,clientY:0,pointerId:1});
assert.ok(View.backdrop(event(bg,0),event(bg,1),bg));
assert.ok(!View.backdrop(event(image,0),event(bg,1),bg));
assert.ok(!View.backdrop(event(bg,0),event(bg,30),bg));
assert.ok(!View.backdrop(event(image,0),event(image,1),bg));
console.log("PASS: fit, cursor zoom, limits, isolated views, drag bounds and backdrop clicks");

const area = {scrollLeft:0, scrollTop:0};
function wheel(options) {
  let consumed=false;
  View.scrollArea({deltaX:0,deltaY:20,preventDefault(){consumed=true},stopPropagation(){},...options},area);
  return consumed;
}
assert.ok(wheel({}));
assert.ok(wheel({shiftKey:true}));
assert.deepEqual(area,{scrollLeft:20,scrollTop:20});
assert.ok(wheel({deltaX:10,deltaY:0}));
assert.equal(area.scrollLeft,30);
assert.ok(!wheel({ctrlKey:true}));
Object.defineProperty(area,"scrollTop",{get:()=>20,set:()=>{}});
assert.ok(!wheel({}),"At the boundary, allow the outer document to scroll");
console.log("PASS: vertical, horizontal, zoom and scroll boundary routing");
