// Optional ESLint runner. Skips with a notice when eslint is not installed,
// so contributors who only run `npm test` are not blocked.
"use strict";

const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");

let eslintBin;
try {
  // Resolve through require so we honor the lockfile.
  eslintBin = require.resolve("eslint/bin/eslint.js", { paths: [root] });
} catch (_) {
  console.log("eslint not installed - skipping lint step. Run 'npm install' to enable it.");
  process.exit(0);
}

const args = [eslintBin, "--ext", ".js", "src", "scripts"];
const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
process.exit(result.status || 0);
