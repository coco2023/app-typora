"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");

const messages = {
  missing: "未检测到 Java 运行环境。请安装 Java 运行环境后点击「重试」，以显示 PlantUML 绘图结果。",
  broken: "无法启动 Java，请检查安装路径和运行权限后重试。",
  jar: "应用内置的 PlantUML 组件缺失或损坏，请修复或重新安装应用。",
  timeout: "PlantUML 渲染超时，请简化图表后重试。",
  syntax: "PlantUML 绘图失败，请检查源码语法。",
};

function execute(java, args, input) {
  return new Promise(resolve => {
    const child = execFile(java, args, { windowsHide: true, timeout: 15000, maxBuffer: 8 << 20 },
      (err, out, stderr) => resolve({ err, out, stderr }));
    child.stdin?.on("error", () => {});
    child.stdin?.end(input);
  });
}

async function render(source, jar, env = process.env, run = execute) {
  if (!fs.existsSync(jar)) return { error: messages.jar };
  if (typeof source !== "string" || source.length > 200000) return { error: messages.syntax };
  const dirs = [env.JAVA_HOME && path.join(env.JAVA_HOME, "bin"), ...(env.PATH || "").split(path.delimiter)];
  const java = process.platform === "win32" ? "java.exe" : "java";
  let error = messages.missing;
  for (const dir of new Set(dirs)) {
    if (!dir || !path.isAbsolute(dir)) continue;
    const bin = path.join(dir, java);
    if (!fs.existsSync(bin)) continue;
    const check = await run(bin, ["-version"]);
    const version = /version "(?:1\.)?(\d+)/.exec(check.stderr + check.out)?.[1];
    if (check.err || !version) { error = messages.broken; continue; }
    if (+version < 8) { error = "当前 Java 版本为 " + version + "，请升级至 Java 8 或更高版本后重试。"; continue; }
    const { err, out, stderr } = await run(bin, [
      "-Djava.awt.headless=true", "-DPLANTUML_SECURITY_PROFILE=SANDBOX", "-Xmx256m",
      "-jar", jar, "-charset", "UTF-8", "-tsvg", "-failfast2", "-pipe"
    ], source);
    if (err?.killed) return { error: messages.timeout };
    if (/jarfile|NoClassDefFoundError|main class/i.test(stderr)) return { error: messages.jar };
    if (err || !out.includes("<svg")) return { error: messages.syntax };
    return { svg: out };
  }
  return { error };
}

// Bound JVM concurrency when opening documents containing many diagrams.
const lanes = [Promise.resolve(), Promise.resolve()];
let next = 0;
function enqueue(source, jar) {
  const slot = next++ % lanes.length;
  return lanes[slot] = lanes[slot].then(() => render(source, jar)).catch(() => ({ error: messages.broken }));
}
module.exports = { render, enqueue };
