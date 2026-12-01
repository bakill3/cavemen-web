// End-to-end: real extension, real service worker, real content scripts.
// Chat-site URLs are routed to local fixtures, so nothing touches the network.
"use strict";

const path = require("path");
const fs = require("fs");
const { test: base, expect, chromium } = require("@playwright/test");

const root = path.resolve(__dirname, "..", "..");
const fixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

const test = base.extend({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      headless: true,
      viewport: { width: 1100, height: 800 },
      args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`]
    });
    // Serve fixtures at the real hostnames; block anything else.
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "chrome-extension:") return route.continue();
      if (url.hostname === "chatgpt.com" || url.hostname === "claude.ai") {
        return route.fulfill({ contentType: "text/html", body: fixture("contenteditable.html") });
      }
      if (url.hostname === "chat.deepseek.com") {
        return route.fulfill({ contentType: "text/html", body: fixture("textarea.html") });
      }
      if (url.hostname === "example.com") {
        return route.fulfill({ contentType: "text/html", body: fixture("contenteditable.html") });
      }
      return route.abort();
    });
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent("serviceworker");
    // Wait for onInstalled to finish seeding, or it can overwrite whatever
    // a test writes first.
    await expect.poll(() => sw.evaluate(async () => {
      const s = await chrome.storage.local.get(["stats", "sessionStats"]);
      return !!(s.stats && s.sessionStats);
    })).toBe(true);
    await use(sw);
  },
  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  }
});

async function getStorage(worker) {
  return worker.evaluate(() => chrome.storage.local.get(null));
}

async function setStorage(worker, patch) {
  await worker.evaluate((p) => chrome.storage.local.set(p), patch);
}

async function openChat(context, url = "https://chatgpt.com/") {
  const page = await context.newPage();
  await page.goto(url);
  await expect(page.locator("#caveman-web-badge")).toBeVisible();
  return page;
}

async function sent(page) {
  return page.evaluate(() => window.__sent.slice());
}

test.describe("install", () => {
  test("seeds defaults and opens the welcome page", async ({ context, worker, extensionId }) => {
    await expect.poll(async () => (await getStorage(worker)).mode).toBe("full");
    await expect.poll(() => context.pages().some((p) => p.url().includes(`${extensionId}/src/welcome/welcome.html`))).toBe(true);
  });
});

test.describe("contenteditable site (ChatGPT pattern)", () => {
  test("Enter injects the instruction once and sends", async ({ context }) => {
    const page = await openChat(context);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("what is rust ownership");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toHaveLength(1);
    const [msg] = await sent(page);
    expect(msg).toMatch(/^\[Caveman full\] CAVEMAN MODE\./);
    expect(msg).toMatch(/what is rust ownership\s*$/);
  });

  test("clicking send injects too", async ({ context }) => {
    const page = await openChat(context);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("hello there");
    await page.locator('[data-testid="send-button"]').click();
    await expect.poll(() => sent(page)).toHaveLength(1);
    expect((await sent(page))[0]).toMatch(/^\[Caveman full\]/);
  });

  test("a quick follow-up right after a send still gets the instruction", async ({ context }) => {
    // Regression: a 250 ms post-send guard used to let the next Enter fall
    // through to the site's own send with no instruction.
    const page = await openChat(context);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("first");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toHaveLength(1);
    await page.keyboard.type("second");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toHaveLength(2);
    const [a, b] = await sent(page);
    expect(a).toMatch(/^\[Caveman full\][\s\S]*first\s*$/);
    expect(b).toMatch(/^\[Caveman full\][\s\S]*second\s*$/);
  });

  test("text that already has a marker is sent untouched", async ({ context }) => {
    const page = await openChat(context);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("[Caveman full] already tagged");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toHaveLength(1);
    expect((await sent(page))[0]).toBe("[Caveman full] already tagged");
  });

  test("Shift+Enter inserts a newline instead of sending", async ({ context }) => {
    const page = await openChat(context);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("line one");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("line two");
    expect(await sent(page)).toHaveLength(0);
  });

  test("append placement puts the instruction after the prompt", async ({ context, worker }) => {
    await setStorage(worker, { promptPlacement: "append" });
    const page = await openChat(context);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("hello");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toHaveLength(1);
    expect((await sent(page))[0]).toMatch(/^hello\s+---\s+\[Caveman full\]/);
  });

  test("custom per-site prompt replaces the mode text", async ({ context, worker }) => {
    await setStorage(worker, { customPrompts: { chatgpt: "Answer in one line." } });
    const page = await openChat(context);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("hi");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toHaveLength(1);
    expect((await sent(page))[0]).toMatch(/^\[Caveman full\] Answer in one line\./);
  });

  test("disabled site is left alone", async ({ context, worker }) => {
    await setStorage(worker, { sites: { chatgpt: false } });
    const page = await context.newPage();
    await page.goto("https://chatgpt.com/");
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("plain");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toHaveLength(1);
    expect((await sent(page))[0]).toBe("plain");
    await expect(page.locator("#caveman-web-badge")).toBeHidden();
  });

  test("globally off: nothing injected, badge shows OFF", async ({ context, worker }) => {
    await setStorage(worker, { enabled: false });
    const page = await openChat(context);
    await expect(page.locator("#caveman-web-badge")).toContainText(/off/i);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("plain");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toHaveLength(1);
    expect((await sent(page))[0]).toBe("plain");
  });
});

test.describe("textarea site (DeepSeek pattern)", () => {
  test("injects into a React-style textarea and clicks the scoped send control", async ({ context }) => {
    const page = await openChat(context, "https://chat.deepseek.com/");
    await page.locator("#chat-input").click();
    await page.keyboard.type("explain mTLS");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toHaveLength(1);
    expect((await sent(page))[0]).toMatch(/^\[Caveman full\][\s\S]*explain mTLS$/);
    expect(await page.evaluate(() => window.__decoyClicks)).toBe(0);
  });
});

test.describe("stats", () => {
  test("service worker records numeric counters, history and per-site stats", async ({ context, worker }) => {
    const page = await openChat(context);
    for (const msg of ["first question here", "second question here"]) {
      await page.locator("#prompt-textarea").click();
      await page.keyboard.type(msg);
      await page.keyboard.press("Enter");
      await page.waitForTimeout(350);
    }
    await expect.poll(async () => (await getStorage(worker)).stats.promptsEnhanced).toBe(2);
    const s = await getStorage(worker);
    expect(s.sessionStats.promptsEnhanced).toBe(2);
    expect(s.siteStats.chatgpt.prompts).toBe(2);
    const days = Object.values(s.history);
    expect(days).toHaveLength(1);
    expect(days[0].prompts).toBe(2);
    expect(JSON.stringify(s)).not.toContain("question");
  });

  test("worker rejects malformed records", async ({ context, extensionId }) => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
    const res = await page.evaluate(() => chrome.runtime.sendMessage({ type: "caveman:record", record: { promptsEnhanced: "lots" } }));
    expect(res.ok).toBe(false);
  });
});

test.describe("hotkeys + badge", () => {
  test("Ctrl+Shift+M cycles mode; Ctrl+Shift+E toggles", async ({ context, worker }) => {
    const page = await openChat(context);
    const badge = page.locator("#caveman-web-badge");
    await expect(badge).toContainText(/full/i);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.press("Control+Shift+M");
    await expect(badge).toContainText(/ultra/i);
    await expect(page.locator("#caveman-web-toast")).toContainText(/ultra/i);
    await expect.poll(async () => (await getStorage(worker)).mode).toBe("ultra");
    await page.keyboard.press("Control+Shift+E");
    await expect(badge).toContainText(/off/i);
    await expect.poll(async () => (await getStorage(worker)).enabled).toBe(false);
  });

  test("clicking the badge cycles mode, and turns Caveman back on when off", async ({ context, worker }) => {
    const page = await openChat(context);
    const badge = page.locator("#caveman-web-badge");
    await badge.click();
    await expect(badge).toContainText(/ultra/i);
    await setStorage(worker, { enabled: false });
    await expect(badge).toContainText(/off/i);
    await badge.click();
    await expect(badge).toContainText(/ultra/i);
    await expect.poll(async () => (await getStorage(worker)).enabled).toBe(true);
  });

  test("mode change from storage updates open tabs live", async ({ context, worker }) => {
    const page = await openChat(context);
    await setStorage(worker, { mode: "wenyan" });
    await expect(page.locator("#caveman-web-badge")).toContainText("文言");
  });

  test("badge does not cause a mutation loop", async ({ context }) => {
    const page = await openChat(context);
    const mutations = await page.evaluate(() => new Promise((resolve) => {
      let n = 0;
      const mo = new MutationObserver((list) => { n += list.length; });
      mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true });
      setTimeout(() => { mo.disconnect(); resolve(n); }, 500);
    }));
    expect(mutations).toBeLessThan(5);
  });
});

test.describe("preview", () => {
  test("shows a diff; Esc cancels; Ctrl+Enter sends", async ({ context, worker }) => {
    await setStorage(worker, { previewBeforeSend: true });
    const page = await openChat(context);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("preview me");
    await page.keyboard.press("Enter");

    const dialog = page.locator("#caveman-web-preview");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".caveman-web-diff-add").first()).toContainText("[Caveman full]");
    await expect(dialog.locator(".caveman-web-diff-same")).toHaveText("preview me");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await sent(page)).toHaveLength(0);

    await page.locator("#prompt-textarea").click();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Control+Enter");
    await expect.poll(() => sent(page)).toHaveLength(1);
    expect((await sent(page))[0]).toMatch(/^\[Caveman full\][\s\S]*preview me\s*$/);
  });

  test("Send original sends unchanged text and records nothing", async ({ context, worker }) => {
    await setStorage(worker, { previewBeforeSend: true });
    const page = await openChat(context);
    await page.locator("#prompt-textarea").click();
    await page.keyboard.type("keep me plain");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Send original" }).click();
    await expect.poll(() => sent(page)).toHaveLength(1);
    expect((await sent(page))[0]).toBe("keep me plain");
    expect((await getStorage(worker)).stats.promptsEnhanced).toBe(0);
  });
});

test.describe("scope", () => {
  test("content script does not run on unlisted sites", async ({ context }) => {
    const page = await context.newPage();
    await page.goto("https://example.com/");
    await page.waitForTimeout(500);
    await expect(page.locator("#caveman-web-badge")).toHaveCount(0);
  });
});

test.describe("popup", () => {
  test("renders dashboard, switches mode, toggles sites", async ({ context, worker, extensionId }) => {
    await setStorage(worker, {
      stats: { promptsEnhanced: 12, instructionTokens: 300, userPromptTokens: 2000, estSavedOutputTokens: 1400, estNetSavedTokens: 1100 }
    });
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
    await expect(page.locator("#stat-net")).toHaveText("1.1k");
    await expect(page.locator("#stat-prompts")).toHaveText("12");
    await expect(page.locator(".site")).toHaveCount(8);

    await page.locator('.mode[data-mode="ultra"]').click();
    await expect.poll(async () => (await getStorage(worker)).mode).toBe("ultra");
    await expect(page.locator("#sample-a")).toContainText("useMemo");

    await page.locator('.site[data-site="poe"] input').click();
    await expect.poll(async () => (await getStorage(worker)).sites.poe).toBe(false);

    await page.locator("#enabled").evaluate((el) => el.click());
    await expect.poll(async () => (await getStorage(worker)).enabled).toBe(false);
    await expect(page.locator("body")).toHaveClass(/is-off/);
  });

  test("language switch translates the UI", async ({ context, extensionId }) => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
    await page.locator("details.group", { has: page.locator("#uiLanguage") }).locator("summary").click();
    await page.locator("#uiLanguage").selectOption("pt");
    await expect(page.locator(".sub")).toHaveText("Faz a IA responder mais curto.");
  });
});
