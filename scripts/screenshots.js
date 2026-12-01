// Regenerates the README screenshots in docs/images/ from the real extension.
//   npm run screenshots
// Loads the unpacked extension in Chromium, seeds demo counters (clearly
// sample data, not usage), and captures the popup, the welcome page and the
// on-page preview dialog against a local mock chat page.
"use strict";

const fs = require("fs");
const path = require("path");
const { chromium } = require("@playwright/test");

const root = path.resolve(__dirname, "..");
const out = path.join(root, "docs", "images");
fs.mkdirSync(out, { recursive: true });

function demoHistory() {
  const history = {};
  const pattern = [3, 5, 2, 0, 6, 8, 4, 7, 9, 5, 11, 6, 10, 12];
  const today = new Date();
  pattern.forEach((prompts, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (pattern.length - 1 - i));
    const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    if (prompts) history[key] = { prompts, saved: prompts * 74, net: prompts * 58 };
  });
  return history;
}

(async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    deviceScaleFactor: 2,
    args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`]
  });
  await context.route("https://chatgpt.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: fs.readFileSync(path.join(root, "tests/e2e/fixtures/contenteditable.html"), "utf8") })
  );

  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent("serviceworker");
  const id = new URL(sw.url()).host;
  await new Promise((r) => setTimeout(r, 800)); // let onInstalled finish

  await sw.evaluate((seed) => chrome.storage.local.set(seed), {
    mode: "full",
    stats: { promptsEnhanced: 412, instructionTokens: 19800, userPromptTokens: 61000, estSavedOutputTokens: 43900, estNetSavedTokens: 24100 },
    sessionStats: { promptsEnhanced: 12, instructionTokens: 580, userPromptTokens: 1800, estSavedOutputTokens: 1300, estNetSavedTokens: 720 },
    history: demoHistory(),
    siteStats: {
      chatgpt: { prompts: 188, net: 11000 }, claude: { prompts: 121, net: 7200 },
      gemini: { prompts: 54, net: 3100 }, deepseek: { prompts: 31, net: 1700 },
      perplexity: { prompts: 18, net: 1100 }
    }
  });

  // Popup
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 380, height: 900 });
  await popup.goto(`chrome-extension://${id}/src/popup/popup.html`);
  await popup.waitForTimeout(900);
  // eslint-disable-next-line no-undef -- runs in the page
  const h = await popup.evaluate(() => document.querySelector(".settings").getBoundingClientRect().top + 8);
  for (const scheme of ["dark", "light"]) {
    await popup.emulateMedia({ colorScheme: scheme });
    await popup.waitForTimeout(300);
    const file = scheme === "dark" ? "popup.png" : "popup-light.png";
    await popup.screenshot({ path: path.join(out, file), fullPage: true, clip: { x: 0, y: 0, width: 380, height: Math.round(h) } });
    console.log(file);
  }

  // Welcome
  const welcome = await context.newPage();
  await welcome.emulateMedia({ colorScheme: "dark" });
  await welcome.setViewportSize({ width: 1280, height: 760 });
  await welcome.emulateMedia({ reducedMotion: "reduce" });
  await welcome.goto(`chrome-extension://${id}/src/welcome/welcome.html`);
  await welcome.waitForTimeout(500);
  await welcome.screenshot({ path: path.join(out, "welcome.png") });
  await welcome.locator("#modes").scrollIntoViewIfNeeded();
  await welcome.locator('.mode-tabs [data-mode="ultra"]').click();
  await welcome.locator("#modes").screenshot({ path: path.join(out, "modes.png") });
  console.log("welcome.png, modes.png");

  // Preview dialog on a mock chat page
  await sw.evaluate(() => chrome.storage.local.set({ previewBeforeSend: true, mode: "full" }));
  const chat = await context.newPage();
  await chat.emulateMedia({ colorScheme: "dark" });
  await chat.setViewportSize({ width: 1100, height: 640 });
  await chat.goto("https://chatgpt.com/");
  await chat.locator("#caveman-web-badge").waitFor();
  await chat.locator("#prompt-textarea").click();
  await chat.keyboard.type("Why does my React component keep re-rendering?");
  await chat.keyboard.press("Enter");
  await chat.locator("#caveman-web-preview").waitFor();
  await chat.waitForTimeout(300);
  const box = await chat.locator("#caveman-web-preview").boundingBox();
  await chat.screenshot({
    path: path.join(out, "preview.png"),
    clip: { x: box.x - 24, y: box.y - 24, width: 1100 - box.x + 24, height: 640 - box.y + 24 }
  });
  console.log("preview.png");

  await context.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
