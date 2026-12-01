"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { load, plain } = require("./_load");

const ns = load();
const S = ns.state;

test("defaults: shape and site maps generated from the registry", () => {
  const d = plain(ns.defaults);
  assert.equal(d.enabled, true);
  assert.equal(d.mode, "full");
  assert.deepEqual(Object.keys(d.sites), plain(ns.sites.keys()));
  assert.deepEqual(Object.keys(d.customPrompts), plain(ns.sites.keys()));
  assert.ok(Object.values(d.sites).every((v) => v === true));
  assert.equal(d.hotkeyBindings.cycle.key, "m");
  assert.equal(d.hotkeyBindings.toggle.key, "e");
  assert.deepEqual(d.history, {});
});

test("withDefaults merges nested maps and fixes bad values", () => {
  const s = plain(S.withDefaults({
    mode: "bogus",
    promptPlacement: "sideways",
    sites: { chatgpt: false },
    stats: { promptsEnhanced: 7 },
    history: "not an object"
  }));
  assert.equal(s.mode, "full");
  assert.equal(s.promptPlacement, "prepend");
  assert.equal(s.sites.chatgpt, false);
  assert.equal(s.sites.claude, true, "new/unspecified sites default on");
  assert.equal(s.stats.promptsEnhanced, 7);
  assert.equal(s.stats.estNetSavedTokens, 0);
  assert.deepEqual(s.history, {});
});

test("withDefaults never mutates the shared defaults object", () => {
  const s = S.withDefaults({});
  s.sites.chatgpt = false;
  s.stats.promptsEnhanced = 99;
  assert.equal(ns.defaults.sites.chatgpt, true);
  assert.equal(ns.defaults.stats.promptsEnhanced, 0);
});

test("computeRecord produces numbers only, never text", () => {
  const rec = plain(S.computeRecord("explain rust ownership in depth please", "CAVEMAN MODE.", "full", "claude"));
  assert.equal(rec.site, "claude");
  assert.equal(rec.promptsEnhanced, 1);
  for (const k of S.STAT_KEYS) assert.equal(typeof rec[k], "number");
  assert.ok(!JSON.stringify(rec).includes("rust"), "record contains no prompt text");
  assert.equal(rec.estNetSavedTokens, Math.max(0, rec.estSavedOutputTokens - rec.instructionTokens));
});

test("applyRecord bumps lifetime, session, day and site counters", () => {
  const now = new Date(2026, 11, 1, 10, 0, 0);
  const rec = { site: "chatgpt", promptsEnhanced: 1, instructionTokens: 10, userPromptTokens: 100, estSavedOutputTokens: 40, estNetSavedTokens: 30 };
  let state = plain(ns.defaults);
  state = Object.assign(state, plain(S.applyRecord(state, rec, now)));
  state = Object.assign(state, plain(S.applyRecord(state, rec, now)));
  assert.equal(state.stats.promptsEnhanced, 2);
  assert.equal(state.stats.estNetSavedTokens, 60);
  assert.equal(state.sessionStats.instructionTokens, 20);
  assert.deepEqual(state.history["2026-12-01"], { prompts: 2, saved: 80, net: 60 });
  assert.deepEqual(state.siteStats.chatgpt, { prompts: 2, net: 60 });
});

test("history is pruned to the last 30 days", () => {
  const now = new Date(2026, 11, 31);
  const history = {
    "2026-12-31": { prompts: 1, saved: 1, net: 1 },
    "2026-12-02": { prompts: 1, saved: 1, net: 1 },
    "2026-12-01": { prompts: 1, saved: 1, net: 1 },
    "2025-01-01": { prompts: 1, saved: 1, net: 1 }
  };
  const pruned = plain(S.pruneHistory(history, now));
  assert.deepEqual(Object.keys(pruned).sort(), ["2026-12-02", "2026-12-31"]);
});

test("dayKey uses local calendar date with zero padding", () => {
  assert.equal(S.dayKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("lastNDays is oldest-first and zero-filled across month boundaries", () => {
  const days = plain(S.lastNDays({ "2026-12-01": { prompts: 3, net: 9, saved: 12 } }, 3, new Date(2026, 11, 1)));
  assert.deepEqual(days.map((d) => d.day), ["2026-11-29", "2026-11-30", "2026-12-01"]);
  assert.equal(days[2].prompts, 3);
  assert.equal(days[0].prompts, 0);
});

test("streak counts consecutive active days and tolerates an empty today", () => {
  const h = {
    "2026-11-28": { prompts: 1 },
    "2026-11-29": { prompts: 2 },
    "2026-11-30": { prompts: 1 }
  };
  assert.equal(S.streak(h, new Date(2026, 10, 30)), 3);
  assert.equal(S.streak(h, new Date(2026, 11, 1)), 3, "today empty: streak still alive");
  assert.equal(S.streak(h, new Date(2026, 11, 2)), 0, "a full missed day breaks it");
  assert.equal(S.streak({}, new Date()), 0);
});

test("nextMode cycles through all four modes", () => {
  assert.equal(S.nextMode("lite"), "full");
  assert.equal(S.nextMode("full"), "ultra");
  assert.equal(S.nextMode("ultra"), "wenyan");
  assert.equal(S.nextMode("wenyan"), "lite");
  assert.equal(S.nextMode("bogus"), "lite");
});

test("formatCompact", () => {
  assert.equal(S.formatCompact(0), "0");
  assert.equal(S.formatCompact(999), "999");
  assert.equal(S.formatCompact(1000), "1k");
  assert.equal(S.formatCompact(1250), "1.3k");
  assert.equal(S.formatCompact(34567), "35k");
  assert.equal(S.formatCompact(1500000), "1.5M");
  assert.equal(S.formatCompact("nope"), "0");
});

test("export -> sanitizeImport round-trips settings and drops counters", () => {
  const state = plain(S.withDefaults({ mode: "ultra", sites: { poe: false }, customPrompts: { claude: "Short." } }));
  state.stats.promptsEnhanced = 50;
  const exported = plain(S.exportSettings(state));
  assert.equal(exported.app, "caveman-web");
  assert.equal("stats" in exported, false);
  const clean = plain(S.sanitizeImport(exported));
  assert.equal(clean.mode, "ultra");
  assert.equal(clean.sites.poe, false);
  assert.equal(clean.customPrompts.claude, "Short.");
  assert.equal("stats" in clean, false);
});

test("sanitizeImport rejects junk and unknown keys", () => {
  assert.equal(S.sanitizeImport(null), null);
  assert.equal(S.sanitizeImport([1, 2]), null);
  const clean = plain(S.sanitizeImport({
    mode: "evil",
    enabled: "yes",
    uiLanguage: "<script>",
    __proto__polluted: true,
    stats: { promptsEnhanced: 1e9 },
    hotkeyBindings: { cycle: { key: "x".repeat(100) } },
    customPrompts: { chatgpt: 42, notASite: "x" }
  }));
  assert.equal("mode" in clean, false);
  assert.equal("enabled" in clean, false);
  assert.equal("uiLanguage" in clean, false);
  assert.equal("stats" in clean, false);
  assert.equal("__proto__polluted" in clean, false);
  assert.equal(clean.hotkeyBindings.cycle.key, "m", "oversized binding falls back to default");
  assert.equal(clean.customPrompts.chatgpt, "");
  assert.equal("notASite" in clean.customPrompts, false);
});
