// Runs the Playwright e2e suite. Prints setup instructions instead of a
// stack trace when the dev dependency or browser is missing.
"use strict";

const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");

let cli;
try {
  // Resolve the package root; the cli subpath is not in its "exports" map.
  cli = path.join(path.dirname(require.resolve("@playwright/test/package.json", { paths: [root] })), "cli.js");
} catch (_) {
  console.error("@playwright/test is not installed.");
  console.error("Run: npm install && npx playwright install chromium");
  process.exit(1);
}

const result = spawnSync(process.execPath, [cli, "test", ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit"
});
process.exit(result.status == null ? 1 : result.status);
