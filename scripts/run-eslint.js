// Runs ESLint over src, scripts and tests.
//
// The old runner resolved "eslint/bin/eslint.js", which ESLint's "exports"
// map blocks, so it always reported "not installed" and silently skipped
// linting. Resolve the package root instead.
"use strict";

const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");

let bin;
try {
  bin = path.join(path.dirname(require.resolve("eslint/package.json", { paths: [root] })), "bin", "eslint.js");
} catch (_) {
  console.error("eslint is not installed. Run: npm install");
  process.exit(1);
}

const args = [bin, "--ext", ".js", "--max-warnings", "0", "src", "scripts", "tests", ...process.argv.slice(2)];
const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
process.exit(result.status == null ? 1 : result.status);
