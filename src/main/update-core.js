"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const key = crypto.createPublicKey({ key: require("./update-key.json"), format: "jwk" });
const repository = "coco2023/app-typora";
const latest = "https://api.github.com/repos/" + repository + "/releases/latest";
const page = "https://github.com/" + repository + "/releases";
const versionPattern = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const archive = version => "App-Typora-" + version + "-win-x64.zip";
const asset = (version, file) => page + "/download/v" + version + "/" + file;

function newer(candidate, current) {
  if (typeof candidate !== "string" || !versionPattern.test(candidate) || !versionPattern.test(current)) return false;
  const a = candidate.split(".").map(Number), b = current.split(".").map(Number);
  return (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) > 0;
}

function release(data, current) {
  if (data.draft || data.prerelease || !data.tag_name?.startsWith("v")) return null;
  const version = data.tag_name.slice(1);
  if (!newer(version, current)) return null;
  const zip = data.assets.find(item => item.name === archive(version));
  if (!zip || !data.assets.some(item => item.name === "update.json") ||
      !Number.isSafeInteger(zip.size) || zip.size < 1 || zip.size > 1024 ** 3) {
    throw new Error("发布包不完整，请稍后重试");
  }
  return { version, size: zip.size, notes: String(data.body || "").slice(0, 6000),
    date: String(data.published_at || "").slice(0, 10) };
}

function message({ version, size, sha256 }) {
  return Buffer.from(["AppTypora-win-x64",version,size,sha256].join("\n"));
}

function verify(manifest, info, publicKey = key) {
  return manifest.version === info.version && manifest.size === info.size &&
    /^[a-f0-9]{64}$/.test(manifest.sha256) && typeof manifest.signature === "string" &&
    crypto.verify("sha256", message(manifest), publicKey, Buffer.from(manifest.signature,"base64"));
}

function due(prefs, now = Date.now()) {
  return prefs.enabled !== false && (!prefs.lastAttempt || prefs.lastAttempt > now ||
    now - prefs.lastAttempt >= 6 * 3600 * 1000);
}

async function request(url, signal) {
  // Requests use neither browser cookies nor app/user content.
  const response = await fetch(url, { signal, credentials: "omit",
    headers: { "User-Agent": "AppTypora-Updater", Accept: url === latest ? "application/vnd.github+json" : "*/*" } });
  if (!response.ok || !response.url.startsWith("https://")) throw new Error("GitHub HTTP " + response.status);
  return response;
}

async function download(info, file, signal, progress, get = request, publicKey = key) {
  const metadata = await get(asset(info.version,"update.json"), signal);
  const manifest = await metadata.json();
  if (!verify(manifest, info, publicKey)) throw new Error("更新签名无效，已停止下载");
  const response = await get(asset(info.version, archive(info.version)), signal);
  const hash = crypto.createHash("sha256");
  let total = 0, last = 0;
  const meter = new Transform({
    transform(chunk, encoding, done) {
      total += chunk.length;
      if (total > info.size) return done(new Error("更新包超过声明大小"));
      hash.update(chunk);
      if (Date.now() - last > 120 || total === info.size) {
        last = Date.now();
        progress(total);
      }
      done(null, chunk);
    }
  });
  await pipeline(Readable.fromWeb(response.body), meter, fs.createWriteStream(file,{flags:"wx"}), { signal });
  if (total !== info.size || hash.digest("hex") !== manifest.sha256) throw new Error("更新包校验失败");
  return manifest;
}

module.exports = { latest, page, archive, request, download, verify, due, release, newer, message };
