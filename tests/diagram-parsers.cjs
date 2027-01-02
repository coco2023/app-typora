"use strict";
// Exercise the bundled browser parsers only. SVG layout is covered by Electron.
const vm=require("node:vm");
const fs=require("node:fs");
const assert=require("node:assert/strict");
async function parse() {
  const context=vm.createContext({
    document:{createElement:()=>({style:{}}),currentScript:null,implementation:{hasFeature:()=>true}},
    addEventListener(){}, navigator:{userAgent:"node"}, console, URL, TextEncoder, TextDecoder,
    structuredClone, performance, setTimeout:(fn,ms)=>setTimeout(fn,ms).unref(),clearTimeout,setInterval:()=>0,clearInterval
  });
  context.self=context.window=context;
  for(const f of ["mermaid/mermaid.min","flowchart.js/flowchart.min"]) {
    vm.runInContext(fs.readFileSync("vendor/vditor/dist/js/"+f+".js","utf8"),context);
  }
  const result=await context.mermaid.parse("graph TD\nA-->B");
  assert.match(result.diagramType,/flowchart/);
  assert.equal(context.flowchart.parse("st=>start: Start\ne=>end: End\nst->e").start.key,"st");
  console.log("PASS: Mermaid and Flowchart parsing");
}
parse().catch(e=>{console.error(e.message); process.exitCode=1;});
