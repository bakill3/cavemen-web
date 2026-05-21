// Playwright e2e: validates that the content script's prompt builder + DOM
// helpers actually run against a realistic contenteditable. We do NOT load
// the full extension here (that requires persistent context with extension
// path and chromium with no headless flag). Instead, we side-load the shared
// modules into a mock page and exercise the same code paths. This keeps the
// test deterministic and fast; full extension boot is a follow-up.
"use strict";

const path = require("path");
const url = require("url");

let test, expect;
try {
  ({ test, expect } = require("@playwright/test"));
} catch (_) {
  // @playwright/test missing - run-playwright.js will skip this; nothing to do here.
  return;
}

const root = path.resolve(__dirname, "..", "..");
const mockUrl = url.pathToFileURL(
  path.join(root, "tests", "e2e", "fixtures", "mock-prompt-page.html")
).toString();

test.describe("Caveman injection", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(mockUrl);
    // Side-load the shared bundle so we can drive the same code the extension uses.
    for (const f of [
      "src/shared/defaults.js",
      "src/shared/token-estimator.js",
      "src/shared/prompt-builder.js",
      "src/content/dom-utils.js"
    ]) {
      await page.addScriptTag({ path: path.join(root, f) });
    }
  });

  test("builds prepend marker around user text", async ({ page }) => {
    const built = await page.evaluate(() => {
      const ns = globalThis.CavemanWeb;
      return ns.prompt.build("full", "what is rust ownership", { placement: "prepend" });
    });
    expect(built).toMatch(/^\[Caveman full\]/);
    expect(built).toMatch(/CAVEMAN MODE\./);
    expect(built).toMatch(/what is rust ownership$/);
  });

  test("setContentEditableText drives the editor and fires input", async ({ page }) => {
    await page.evaluate(() => {
      const ed = document.getElementById("prompt-textarea");
      window.__inputs = 0;
      ed.addEventListener("input", () => { window.__inputs += 1; });
      globalThis.CavemanWeb.dom.setContentEditableText(ed, "[Caveman full] hi");
    });
    const text = await page.locator("#prompt-textarea").innerText();
    expect(text).toContain("[Caveman full] hi");
    const inputs = await page.evaluate(() => window.__inputs);
    expect(inputs).toBeGreaterThan(0);
  });

  test("hasMarker detects marker buried beyond 50k chars (append placement)", async ({ page }) => {
    const detected = await page.evaluate(() => {
      const ns = globalThis.CavemanWeb;
      const big = "x".repeat(60000) + "\n\n---\n[Caveman full] CAVEMAN MODE. tail";
      return ns.prompt.hasMarker(big);
    });
    expect(detected).toBe(true);
  });
});
