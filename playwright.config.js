// Playwright config. The suite in tests/e2e loads the real unpacked
// extension into Chromium and serves local mock pages at the real chat-site
// URLs, so manifest matching, the service worker and content scripts all run
// exactly as they do for users. No external network is used.
"use strict";

const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests/e2e",
  timeout: 30 * 1000,
  expect: { timeout: 5000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]]
});
