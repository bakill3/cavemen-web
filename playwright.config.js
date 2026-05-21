// Playwright config for the Caveman Web extension. Loads the extension as a
// persistent context against local mock pages that mimic ChatGPT / Claude /
// generic prompt editors. No external network needed.
"use strict";

const path = require("path");

let defineConfig;
try {
  ({ defineConfig } = require("@playwright/test"));
} catch (_) {
  // Skip exporting when devDeps not present - run-playwright.js handles this.
  module.exports = {};
  return;
}

module.exports = defineConfig({
  testDir: "./tests/e2e",
  timeout: 30 * 1000,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    headless: true,
    viewport: { width: 1024, height: 768 }
  },
  projects: [
    {
      name: "chromium-extension",
      use: {
        // Path to the unpacked extension. The fixture launches a persistent
        // context so the service worker and content scripts boot.
        extensionPath: path.resolve(__dirname)
      }
    }
  ]
});
