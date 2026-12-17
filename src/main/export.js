"use strict";

const fsp = require("node:fs").promises;
const os = require("node:os");
const path = require("node:path");
const { fileURLToPath } = require("node:url");
const { BrowserWindow } = require("electron");

const MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".bmp": "image/bmp",
  ".ico": "image/x-icon",
  ".avif": "image/avif",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".eot": "application/vnd.ms-fontobject",
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function decodeHtmlEntities(value) {
  return String(value)
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function fileToDataUrl(filePath) {
  const stat = await fsp.stat(filePath);
  if (!stat.isFile()) return null;
  if (stat.size > 80 * 1024 * 1024) return null;
  const data = await fsp.readFile(filePath);
  const mime = MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  return `data:${mime};base64,${data.toString("base64")}`;
}

/**
 * Turn a src/href that came out of a local Markdown document into an absolute
 * local path. Remote URLs and data URLs return null because they are already
 * portable in an exported document.
 */
function resolveLocalReference(value, baseDir) {
  let src = decodeHtmlEntities(String(value || "").trim());
  if (!src) return null;
  if (/^(data:|https?:|blob:|about:)/i.test(src)) return null;

  if (src.startsWith("doc://local/")) {
    try {
      const url = new URL(src);
      const decoded = safeDecode(url.pathname).replace(/^\/+/, "").replace(/\//g, path.sep);
      return path.normalize(decoded);
    } catch {
      return null;
    }
  }

  if (src.startsWith("file:")) {
    try {
      return fileURLToPath(src);
    } catch {
      return null;
    }
  }

  src = safeDecode(src.split("#")[0].split("?")[0]);
  if (/^[a-zA-Z]:[\\/]/.test(src) || src.startsWith("\\\\")) {
    return path.normalize(src);
  }
  if (!baseDir) return null;
  return path.resolve(baseDir, src.replace(/^[/\\]+/, ""));
}

async function replaceAsync(input, regex, replacer) {
  const matches = [];
  input.replace(regex, (...args) => {
    matches.push(args);
    return args[0];
  });
  if (!matches.length) return input;
  const replacements = await Promise.all(matches.map((args) => replacer(...args)));
  let index = 0;
  return input.replace(regex, () => replacements[index++]);
}

async function inlineLocalImages(html, baseDir) {
  const imageSrc = /(<img\b[^>]*?\bsrc=)(["'])(.*?)\2/gi;
  return replaceAsync(html, imageSrc, async (match, prefix, quote, src) => {
    const localPath = resolveLocalReference(src, baseDir);
    if (!localPath) return match;
    try {
      const dataUrl = await fileToDataUrl(localPath);
      return dataUrl ? `${prefix}${quote}${dataUrl}${quote}` : match;
    } catch {
      return match;
    }
  });
}

async function inlineKatexFonts(css, katexDir) {
  const fontUrl = /url\((['"]?)([^)'"]+\.(?:woff2?|ttf|otf|eot))(['"]?)\)/gi;
  return replaceAsync(css, fontUrl, async (match, openQuote, relativePath, closeQuote) => {
    const localPath = path.resolve(katexDir, relativePath.replace(/^\.\//, ""));
    try {
      const dataUrl = await fileToDataUrl(localPath);
      return dataUrl ? `url("${dataUrl}")` : match;
    } catch {
      return match;
    }
  });
}

async function readTextIfExists(filePath) {
  try {
    return await fsp.readFile(filePath, "utf8");
  } catch {
    return "";
  }
}

/**
 * Build a self-contained HTML document from the renderer's already-rendered
 * article HTML. Local images become data URLs, KaTeX fonts are inlined and the
 * theme CSS from Vditor is embedded.
 */
async function buildExportHtml({ html = "", baseDir = "", title = "Untitled", theme = "light", appRoot }) {
  const distDir = path.join(appRoot, "vendor", "vditor", "dist");
  const contentTheme = theme === "dark" ? "dark" : "light";
  const codeTheme = theme === "dark" ? "atom-one-dark.min.css" : "github.min.css";

  const [baseCss, contentCss, rawKatexCss, codeCss] = await Promise.all([
    readTextIfExists(path.join(distDir, "index.css")),
    readTextIfExists(path.join(distDir, "css", "content-theme", `${contentTheme}.css`)),
    readTextIfExists(path.join(distDir, "js", "katex", "katex.min.css")),
    readTextIfExists(path.join(distDir, "js", "highlight.js", "styles", codeTheme)),
  ]);
  const katexCss = await inlineKatexFonts(rawKatexCss, path.join(distDir, "js", "katex"));
  const articleHtml = await inlineLocalImages(String(html || ""), baseDir);

  const palette =
    theme === "dark"
      ? { bg: "#1e1e1e", fg: "#d4d4d4", codeBg: "#2a2a2a", border: "#3c3c3c" }
      : theme === "sepia"
        ? { bg: "#faf6ea", fg: "#403a30", codeBg: "#f1e8d5", border: "#dfd3ba" }
        : { bg: "#ffffff", fg: "#2b2b2b", codeBg: "#f6f8fa", border: "#e5e7eb" };

  const appCss = `
:root { color-scheme: ${theme === "dark" ? "dark" : "light"}; }
html, body { margin: 0; padding: 0; background: ${palette.bg}; color: ${palette.fg}; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.export-page { box-sizing: border-box; max-width: 920px; margin: 0 auto; padding: 56px 48px 88px; }
article.vditor-reset {
  padding: 0 !important;
  margin: 0 !important;
  max-width: none !important;
  width: auto !important;
  min-height: 0 !important;
  background: transparent !important;
  color: ${palette.fg};
  overflow: visible !important;
}
article.vditor-reset img { max-width: 100%; height: auto; }
article.vditor-reset table { display: table; width: auto; max-width: 100%; overflow: visible; }
article.vditor-reset pre { overflow-x: auto; }
article.vditor-reset .mermaid, article.vditor-reset .mermaid svg { max-width: 100%; }
article.vditor-reset .katex-display { overflow-x: auto; overflow-y: hidden; }
${theme === "sepia" ? `
article.vditor-reset { color: #403a30 !important; }
article.vditor-reset a { color: #8a5a18 !important; }
article.vditor-reset h1, article.vditor-reset h2 { border-bottom-color: #dfd3ba !important; }
article.vditor-reset blockquote { color: #655b4a !important; border-left-color: #cdbb96 !important; background: #f5efdf !important; }
article.vditor-reset code:not(.hljs):not(.highlight-chroma) { background: #f0e6d2 !important; }
article.vditor-reset pre, article.vditor-reset .hljs { background: #f1e8d5 !important; }
article.vditor-reset table th, article.vditor-reset table td { border-color: #dfd3ba !important; }
article.vditor-reset table tr { background: #fbf8f0 !important; border-color: #dfd3ba !important; }
article.vditor-reset table tbody tr:nth-child(2n) { background: #f5efdf !important; }
article.vditor-reset hr { border-color: #dfd3ba !important; }
` : ""}
${theme === "dark" ? `
article.vditor-reset { color: #d4d4d4 !important; }
article.vditor-reset a { color: #6ea8fe !important; }
article.vditor-reset pre, article.vditor-reset .hljs { background: #2a2a2a !important; }
` : ""}
@media print {
  html, body { background: ${palette.bg} !important; }
  .export-page { max-width: none; margin: 0; padding: 0; }
  article.vditor-reset { font-size: 11pt !important; }
  article.vditor-reset h1, article.vditor-reset h2, article.vditor-reset h3,
  article.vditor-reset h4, article.vditor-reset h5, article.vditor-reset h6 { break-after: avoid; page-break-after: avoid; }
  article.vditor-reset pre, article.vditor-reset table, article.vditor-reset blockquote,
  article.vditor-reset .mermaid, article.vditor-reset .katex-display { break-inside: avoid; page-break-inside: avoid; }
}
@page { size: A4; margin: 18mm 16mm; }
`;

  return `<!doctype html>
<html lang="zh-CN" data-theme="${escapeHtml(theme)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="App Typora">
<title>${escapeHtml(title)}</title>
<style>${baseCss}</style>
<style>${contentCss}</style>
<style>${codeCss}</style>
<style>${katexCss}</style>
<style>${appCss}</style>
</head>
<body>
<main class="export-page">
<article class="vditor-reset">${articleHtml}</article>
</main>
</body>
</html>
`;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDocumentReady(webContents) {
  try {
    await webContents.executeJavaScript(`
      Promise.race([
        (async () => {
          await Promise.all(Array.from(document.images).map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise((resolve) => {
              img.addEventListener('load', resolve, { once: true });
              img.addEventListener('error', resolve, { once: true });
            });
          }));
          if (document.fonts && document.fonts.ready) await document.fonts.ready;
          return true;
        })(),
        new Promise((resolve) => setTimeout(() => resolve(true), 8000))
      ])
    `);
  } catch {
    // Rendering can still proceed if a remote font or image never settles.
  }
}

async function renderPdf(html, targetPath) {
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "app-typora-"));
  const tempFile = path.join(tempDir, "export.html");
  await fsp.writeFile(tempFile, html, "utf8");

  const printWindow = new BrowserWindow({
    show: false,
    width: 1000,
    height: 1300,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  try {
    await printWindow.loadFile(tempFile);
    await waitForDocumentReady(printWindow.webContents);
    await wait(150);
    const pdf = await printWindow.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
    });
    if (!pdf || !pdf.length) throw new Error("PDF 生成失败：输出为空");
    await fsp.writeFile(targetPath, pdf);
    return targetPath;
  } finally {
    if (!printWindow.isDestroyed()) printWindow.destroy();
    await fsp.rm(tempDir, { recursive: true, force: true });
  }
}

module.exports = {
  buildExportHtml,
  renderPdf,
  resolveLocalReference,
  inlineLocalImages,
  escapeHtml,
};
