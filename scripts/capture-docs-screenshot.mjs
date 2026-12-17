import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const targetPath = path.join(root, "docs", "mockups", "screenshot.png");
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "app-typora-shot-"));
const userData = path.join(tempRoot, "user-data");
fs.mkdirSync(userData, { recursive: true });

let electronApp;
try {
  electronApp = await electron.launch({
    executablePath: path.join(root, "node_modules", "electron", "dist", "electron.exe"),
    args: ["."],
    cwd: root,
    env: { ...process.env, APPTYPORA_TEST: "1", APPTYPORA_USER_DATA: userData },
    timeout: 60000,
  });
  const page = await electronApp.firstWindow();
  await page.waitForSelector("#editor .vditor-ir .vditor-reset", { timeout: 60000 });
  await page.waitForFunction(
    () => document.querySelector("#doc-title")?.textContent === "欢迎使用.md",
    null,
    { timeout: 30000 },
  );

  await electronApp.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    window.setSize(1440, 900);
    window.center();
  });
  await page.setViewportSize({ width: 1440, height: 860 }).catch(() => {});
  await page.waitForTimeout(2400);

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  await page.screenshot({ path: targetPath });
  console.log("Captured", targetPath);

  // Close cleanly; the welcome draft is not dirty.
  await electronApp.close();
  electronApp = null;
} finally {
  if (electronApp) await electronApp.close().catch(() => {});
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
