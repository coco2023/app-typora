import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "node_modules", "vditor");
const target = path.join(root, "vendor", "vditor");

if (!fs.existsSync(path.join(source, "dist"))) {
  console.error("Vditor is not installed. Run `pnpm install` first.");
  process.exit(1);
}

fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });
fs.cpSync(path.join(source, "dist"), path.join(target, "dist"), { recursive: true });
for (const name of ["LICENSE", "README.md"]) {
  const file = path.join(source, name);
  if (fs.existsSync(file)) {
    fs.copyFileSync(file, path.join(target, name));
  }
}
console.log(`Vendored Vditor dist into ${target}`);

const readers = path.join(root, "vendor", "readers");
for (const [pkg, files] of Object.entries({
  "pdfjs-dist": ["build/pdf.min.mjs", "build/pdf.worker.min.mjs", "cmaps", "standard_fonts", "wasm", "LICENSE"],
  "@e965/xlsx": ["dist/xlsx.full.min.js", "dist/LICENSE"],
  jszip: ["dist/jszip.min.js", "LICENSE.markdown"],
})) {
  for (const file of files) {
    fs.cpSync(path.join(root, "node_modules", pkg, file), path.join(readers, pkg, file), { recursive: true });
  }
}
