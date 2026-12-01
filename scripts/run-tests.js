// Runs the unit suite with Node's built-in test runner. No dependencies.
//   node scripts/run-tests.js            # run tests
//   node scripts/run-tests.js --coverage # with coverage (Node 22+)
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const dir = path.resolve(__dirname, "..", "tests", "unit");
const files = fs.readdirSync(dir)
  .filter((f) => f.endsWith(".test.js"))
  .map((f) => path.join(dir, f));

const args = ["--test"];
if (process.argv.includes("--coverage")) args.push("--experimental-test-coverage");
args.push(...files);

const result = spawnSync(process.execPath, args, { stdio: "inherit" });
process.exit(result.status == null ? 1 : result.status);
