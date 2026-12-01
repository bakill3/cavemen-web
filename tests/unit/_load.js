// Loads the extension's shared browser scripts into an isolated VM context,
// the same way the manifest loads them into a page: plain scripts that hang
// their API off globalThis.CavemanWeb.
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..", "..");

const ORDER = [
  "src/shared/sites.js",
  "src/shared/defaults.js",
  "src/shared/token-estimator.js",
  "src/shared/prompt-builder.js",
  "src/shared/state.js",
  "src/shared/samples.js"
];

function load(files) {
  const sandbox = { console, Date, JSON, Math };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const f of files || ORDER) {
    vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  }
  // Round-trip through JSON so objects created inside the VM compare
  // cleanly with deepStrictEqual (different realm prototypes otherwise).
  return ctx.CavemanWeb;
}

function plain(v) {
  return JSON.parse(JSON.stringify(v));
}

module.exports = { load, plain, root };
