import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

export function compile(output, version, key) {
  if (key.kty !== "RSA" || key.e !== "AQAB" || !/^\d+\.\d+\.\d+$/.test(version)) throw Error("Bad update key/version");
  const code = fs.readFileSync(new URL("./AppUpdater.cs",import.meta.url),"utf8")
    .replace("__MODULUS__",Buffer.from(key.n,"base64url").toString("base64")).replace("__VERSION__",version);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(),"typora-compile-"));
  const source = path.join(temp,"AppUpdater.cs");
  try {
    fs.writeFileSync(source,code);
    const compiler = path.join(process.env.SystemRoot,"Microsoft.NET","Framework64","v4.0.30319","csc.exe");
    execFileSync(compiler,["/nologo","/target:winexe","/optimize+","/r:System.IO.Compression.dll",
      "/r:System.IO.Compression.FileSystem.dll","/out:"+output,source],{stdio:"inherit"});
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
}
