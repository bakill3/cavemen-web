// Defaults shared by popup, content scripts, welcome page and the service worker.
// Site-keyed maps are generated from the registry in sites.js so a new site
// only has to be declared once.
(function () {
  var siteKeys = (globalThis.CavemanWeb && globalThis.CavemanWeb.sites)
    ? globalThis.CavemanWeb.sites.keys()
    : ["chatgpt", "claude", "gemini", "deepseek", "mistral", "qwen", "perplexity", "poe"];

  function siteMap(value) {
    var out = {};
    siteKeys.forEach(function (k) { out[k] = value; });
    return out;
  }

  function emptyStats() {
    return {
      promptsEnhanced: 0,
      instructionTokens: 0,
      userPromptTokens: 0,
      estSavedOutputTokens: 0,
      estNetSavedTokens: 0
    };
  }

  var DEFAULTS = {
    enabled: true,
    mode: "full", // "lite" | "full" | "ultra" | "wenyan"
    promptPlacement: "prepend", // "prepend" | "append"
    previewBeforeSend: false,
    hotkeys: true,
    hotkeyBindings: {
      cycle: { ctrl: true, shift: true, alt: false, meta: false, key: "m" },
      toggle: { ctrl: true, shift: true, alt: false, meta: false, key: "e" }
    },
    showBadge: true,
    toolbarBadge: true,
    uiLanguage: "en",
    debug: false,
    sites: siteMap(true),
    customPrompts: siteMap(""),
    stats: emptyStats(),
    sessionStats: emptyStats(),
    // Numeric counters only, keyed by local date ("2026-12-01") and by site
    // key. No prompt text, no URLs.
    history: {},
    siteStats: {}
  };

  globalThis.CavemanWeb = globalThis.CavemanWeb || {};
  globalThis.CavemanWeb.defaults = DEFAULTS;
  globalThis.CavemanWeb.emptyStats = emptyStats;
  globalThis.CAVEMAN_DEFAULTS = DEFAULTS;
})();
