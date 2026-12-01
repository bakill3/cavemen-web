// Guards against drift between manifest.json, package.json, the site
// registry and the adapters. These are the mistakes that ship broken builds.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { load, plain, root } = require("./_load");

const ns = load();
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const sorted = (a) => a.slice().sort();

test("manifest and package.json versions match", () => {
  assert.equal(manifest.version, pkg.version);
});

test("manifest is MV3 with storage as the only API permission", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["storage"]);
});

test("host_permissions match the site registry exactly", () => {
  assert.deepEqual(sorted(manifest.host_permissions), sorted(plain(ns.sites.matchPatterns())));
});

test("content script matches equal host_permissions", () => {
  assert.deepEqual(sorted(manifest.content_scripts[0].matches), sorted(manifest.host_permissions));
});

test("every file referenced by the manifest exists", () => {
  const files = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
    ...manifest.content_scripts.flatMap((c) => [...c.js, ...(c.css || [])])
  ];
  for (const f of files) assert.ok(fs.existsSync(path.join(root, f)), f + " exists");
});

test("content scripts load shared modules before their consumers", () => {
  const js = manifest.content_scripts[0].js;
  const before = (a, b) => assert.ok(js.indexOf(a) < js.indexOf(b), `${a} before ${b}`);
  before("src/shared/browser-polyfill.js", "src/shared/storage.js");
  before("src/shared/sites.js", "src/shared/defaults.js");
  before("src/shared/token-estimator.js", "src/shared/state.js");
  before("src/content/dom-utils.js", "src/content/site-adapters.js");
  assert.equal(js[js.length - 1], "src/content/content-script.js");
});

test("service worker importScripts paths exist", () => {
  const sw = fs.readFileSync(path.join(root, "src/background/service-worker.js"), "utf8");
  const paths = [...sw.matchAll(/"(\/src\/[^"]+\.js)"/g)].map((m) => m[1]);
  assert.ok(paths.length >= 4);
  for (const p of paths) assert.ok(fs.existsSync(path.join(root, p)), p + " exists");
});

test("every registered site has an adapter", () => {
  const src = fs.readFileSync(path.join(root, "src/content/site-adapters.js"), "utf8");
  for (const key of ns.sites.keys()) {
    assert.match(src, new RegExp(`defineAdapter\\(\\{\\s*key: "${key}"`), key + " adapter");
  }
});

test("site registry entries are well formed and unique", () => {
  const keys = new Set();
  const hosts = new Set();
  for (const s of plain(ns.sites.list)) {
    assert.match(s.key, /^[a-z0-9]+$/);
    assert.ok(!keys.has(s.key), "unique key " + s.key);
    keys.add(s.key);
    assert.match(s.color, /^#[0-9a-f]{6}$/i);
    assert.match(s.url, /^https:\/\//);
    for (const h of s.hosts) {
      assert.ok(!hosts.has(h), "unique host " + h);
      hosts.add(h);
    }
  }
});

test("forHost matches exact hosts and subdomains, nothing else", () => {
  assert.equal(ns.sites.forHost("chatgpt.com").key, "chatgpt");
  assert.equal(ns.sites.forHost("www.perplexity.ai").key, "perplexity");
  assert.equal(ns.sites.forHost("CLAUDE.AI").key, "claude");
  assert.equal(ns.sites.forHost("evilchatgpt.com"), null);
  assert.equal(ns.sites.forHost("chatgpt.com.evil.io"), null);
  assert.equal(ns.sites.forHost("example.com"), null);
  assert.equal(ns.sites.forHost(""), null);
});

test("every popup i18n language covers the English keys it is shown with", () => {
  const ctx = load(["src/popup/i18n.js"]);
  const { STRINGS } = ctx.i18n;
  const html = fs.readFileSync(path.join(root, "src/popup/popup.html"), "utf8");
  const used = [...html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map((m) => m[1]);
  for (const key of used) assert.ok(key in STRINGS.en, "en has " + key);
  for (const lang of Object.keys(STRINGS)) {
    for (const key of Object.keys(STRINGS[lang])) {
      assert.ok(key in STRINGS.en, `${lang}.${key} exists in en`);
    }
  }
});
