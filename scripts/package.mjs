import { compile } from "./compile-updater.mjs";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { packager } from "@electron/packager";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(root, "..", "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const releaseDir = path.join(workspaceRoot, "data", "app-typora", "release", "v" + pkg.version);
const docsDir = path.join(root, "docs");
const appName = "AppTypora";
const archiveName = `App-Typora-${pkg.version}-win-x64.zip`;
const electronVersion = JSON.parse(
  fs.readFileSync(path.join(root, "node_modules", "electron", "package.json"), "utf8"),
).version;

function run(command, args, options = {}) {
  execFileSync(command, args, { stdio: "inherit", ...options });
}

function findFile(directory, fileName, depth = 0) {
  if (!directory || depth > 3) return null;
  let entries;
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isFile() && entry.name === fileName) return fullPath;
    if (entry.isDirectory()) {
      const nested = findFile(fullPath, fileName, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

function cachedElectronZipDir() {
  if (process.platform !== "win32") return null;
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return null;
  const cacheRoot = path.join(localAppData, "electron", "Cache");
  const zip = findFile(cacheRoot, `electron-v${electronVersion}-win32-x64.zip`);
  return zip ? path.dirname(zip) : null;
}

const offlineZipDir = cachedElectronZipDir();
if (offlineZipDir) console.log(`Using cached Electron archive: ${offlineZipDir}`);

run(process.execPath, [path.join(root, "scripts", "copy-vendor.mjs")], { cwd: root });

const existingAppDirs = fs.existsSync(releaseDir)
  ? fs.readdirSync(releaseDir).filter((name) => name.startsWith(`${appName}-win32`))
  : [];
for (const name of existingAppDirs) {
  fs.rmSync(path.join(releaseDir, name), { recursive: true, force: true });
}
const zipPath = path.join(releaseDir, archiveName);
fs.rmSync(zipPath, { force: true });
fs.mkdirSync(releaseDir, { recursive: true });

const appPaths = await packager({
  dir: root,
  out: releaseDir,
  name: appName,
  executableName: appName,
  platform: "win32",
  arch: "x64",
  overwrite: true,
  prune: true,
  asar: false,
  electronZipDir: offlineZipDir || undefined,
  icon: path.join(root, "assets", "icon.ico"),
  appVersion: pkg.version,
  appCopyright: "Copyright © 2026 App Typora",
  win32metadata: {
    CompanyName: "App Typora",
    FileDescription: "App Typora — 免费离线的 Markdown 编辑器",
    ProductName: "App Typora",
    InternalName: appName,
    OriginalFilename: `${appName}.exe`,
  },
  ignore: [
    /^\/vendor\/plantuml($|\/)/,
    /^\/\.github($|\/)/,
    /^\/release($|\/)/,
    /^\/tests($|\/)/,
    /^\/scripts($|\/)/,
    /^\/docs($|\/)/,
    /^\/README\.md$/,
    /^\/node_modules($|\/)/,
    /^\/\.git($|\/)/,
    /^\/\.dsh-notes($|\/)/,
    /^\/pnpm-lock\.yaml$/,
    /^\/tests\/.*/,
  ],
});

if (!appPaths || !appPaths.length) {
  throw new Error("Electron Packager did not produce an application directory.");
}
const portable = appPaths[0];
const appPath = path.join(portable, "current");
fs.mkdirSync(appPath);
fs.cpSync(path.join(root, "vendor/plantuml"), path.join(portable, "resources/plantuml"), { recursive: true });
for (const file of fs.readdirSync(portable)) {
  if (file !== "current") fs.renameSync(path.join(portable,file),path.join(appPath,file));
}
compile(path.join(appPath,"AppUpdater.exe"),pkg.version,JSON.parse(fs.readFileSync(path.join(root,"src/main/update-key.json"),"utf8")));
console.log(`Packaged application: ${appPath}`);

// The Electron Packager ignore list above keeps docs out of resources/app. Add
// the user-facing README and the complete docs folder to the distribution root
// so the ZIP is self-explanatory and GitHub-style relative links work.
fs.copyFileSync(path.join(root, "README.md"), path.join(appPath, "README.md"));
fs.copyFileSync(path.join(root, "CHANGELOG.md"), path.join(appPath, "CHANGELOG.md"));
fs.cpSync(docsDir, path.join(appPath, "docs"), { recursive: true });

if (process.platform === "win32") {
  run("tar.exe", ["-a", "-cf", zipPath, "-C", releaseDir, path.basename(portable)]);
  console.log(`Created portable archive: ${zipPath}`);
}

console.log("Done.");
