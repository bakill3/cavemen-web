// Builds store-ready packages with zero dependencies.
//
//   npm run build        -> dist/caveman-web-<version>-chrome.zip
//                           dist/caveman-web-<version>-firefox.zip
//
// Chrome uses manifest.json as-is (MV3 service worker). Firefox MV3 does not
// support background.service_worker, so its manifest swaps in
// background.scripts with the shared files loaded first.
"use strict";

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const version = manifest.version;

// ---------- File selection ----------

function walk(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = path.posix.join(dir, e.name);
    return e.isDirectory() ? walk(rel) : [rel];
  });
}

const files = [
  ...walk("src"),
  "assets/icon16.png",
  "assets/icon32.png",
  "assets/icon48.png",
  "assets/icon128.png",
  "LICENSE"
].filter((f) => !/\.(map|md)$/.test(f)).sort();

// ---------- Minimal ZIP writer (store + deflate, no deps) ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Fixed timestamp (2026-01-01 00:00) keeps builds reproducible.
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);

    offset += local.length + nameBuf.length + body.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

// ---------- Manifests ----------

function firefoxManifest() {
  const m = JSON.parse(JSON.stringify(manifest));
  const sw = fs.readFileSync(path.join(root, m.background.service_worker), "utf8");
  const shared = [...sw.matchAll(/"\/(src\/shared\/[^"]+\.js)"/g)].map((x) => x[1]);
  m.background = { scripts: [...shared, m.background.service_worker] };
  return m;
}

function build(target, manifestObj) {
  const entries = [{ name: "manifest.json", data: Buffer.from(JSON.stringify(manifestObj, null, 2) + "\n") }];
  for (const f of files) entries.push({ name: f, data: fs.readFileSync(path.join(root, f)) });
  const buf = zip(entries);
  const out = path.join(dist, `caveman-web-${version}-${target}.zip`);
  fs.writeFileSync(out, buf);
  return { out, size: buf.length, count: entries.length };
}

fs.mkdirSync(dist, { recursive: true });
for (const [target, m] of [["chrome", manifest], ["firefox", firefoxManifest()]]) {
  const { out, size, count } = build(target, m);
  console.log(`${target.padEnd(8)} ${path.relative(root, out)}  ${count} files  ${(size / 1024).toFixed(1)} KB`);
}
