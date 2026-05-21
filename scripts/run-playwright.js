// Optional Playwright runner. Skips with a notice when @playwright/test is
// not installed, so the default `npm test` does not require browsers.
"use strict";

const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");

let pwBin;
try {
  pwBin = require.resolve("@playwright/test/cli.js", { paths: [root] });
} catch (_) {
  console.log("@playwright/test not installed - skipping e2e step.");
  console.log("Install with: npm install && npx playwright install chromium");
  process.exit(0);
}

const result = spawnSync(process.execPath, [pwBin, "test"], {
  cwd: root,
  stdio: "inherit"
});
process.exit(result.status || 0);
