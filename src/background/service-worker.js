// Background worker.
//
// - Seeds and migrates settings on install/update.
// - Owns all counter writes, so two chat tabs sending at the same moment
//   can't overwrite each other's stats (single serialized queue).
// - Keeps the toolbar icon badge in sync with mode and on/off state.
// - Opens the welcome page once, on first install.
//
// Chrome runs this file as an MV3 service worker and loads the shared files
// with importScripts. Firefox runs it as a background script, with the same
// shared files listed before it in the generated manifest (see scripts/build.js).
/* global importScripts */
if (typeof importScripts === "function" && typeof globalThis.CavemanWeb === "undefined") {
  importScripts(
    "/src/shared/browser-polyfill.js",
    "/src/shared/sites.js",
    "/src/shared/defaults.js",
    "/src/shared/token-estimator.js",
    "/src/shared/state.js"
  );
}

(function () {
  var api = globalThis.chrome || globalThis.browser;
  var ns = globalThis.CavemanWeb;
  var LEGACY_KEYS = ["visibleInjection"];

  var BADGE_TEXT = { lite: "L", full: "F", ultra: "U", wenyan: "文" };
  var MODE_NAMES = { lite: "Lite", full: "Full", ultra: "Ultra", wenyan: "Wenyan" };

  function getAll() {
    return api.storage.local.get(null);
  }

  function set(patch) {
    return api.storage.local.set(patch);
  }

  async function refreshBadge(state) {
    if (!api.action) return;
    try {
      var s = state || ns.state.withDefaults(await getAll());
      if (s.toolbarBadge === false) {
        await api.action.setBadgeText({ text: "" });
        await api.action.setTitle({ title: "Caveman Web" });
        return;
      }
      var on = !!s.enabled;
      await api.action.setBadgeText({ text: on ? (BADGE_TEXT[s.mode] || "F") : "OFF" });
      await api.action.setBadgeBackgroundColor({ color: on ? "#8a6f3a" : "#4a4238" });
      if (api.action.setBadgeTextColor) {
        await api.action.setBadgeTextColor({ color: on ? "#fff7e6" : "#c9bfa9" });
      }
      await api.action.setTitle({
        title: on
          ? "Caveman Web: " + (MODE_NAMES[s.mode] || "Full") + " mode"
          : "Caveman Web: off"
      });
    } catch (err) {
      console.warn("[Caveman Web] badge refresh failed:", err);
    }
  }

  // ---- Settings seed / migration ----
  api.runtime.onInstalled.addListener(async function (details) {
    try {
      var stored = await getAll();
      var merged = ns.state.withDefaults(stored);
      merged.sessionStats = ns.emptyStats();
      LEGACY_KEYS.forEach(function (k) { delete merged[k]; });
      await api.storage.local.remove(LEGACY_KEYS);
      await set(merged);
      await refreshBadge(merged);
      if (details && details.reason === "install" && api.tabs && api.runtime.getURL) {
        api.tabs.create({ url: api.runtime.getURL("src/welcome/welcome.html") });
      }
    } catch (err) {
      console.warn("[Caveman Web] onInstalled failed:", err);
    }
  });

  // "Session" in the popup means "since the browser started".
  if (api.runtime.onStartup) {
    api.runtime.onStartup.addListener(async function () {
      try {
        await set({ sessionStats: ns.emptyStats() });
        await refreshBadge();
      } catch (err) {
        console.warn("[Caveman Web] onStartup failed:", err);
      }
    });
  }

  // ---- Serialized counter updates ----
  var queue = Promise.resolve();

  function record(rec) {
    var job = queue.then(async function () {
      var state = await getAll();
      var patch = ns.state.applyRecord(state, rec, new Date());
      await set(patch);
      return patch;
    });
    // Keep the chain alive even if one write fails.
    queue = job.catch(function (err) {
      console.warn("[Caveman Web] record failed:", err);
    });
    return job;
  }

  function isValidRecord(r) {
    if (!r || typeof r !== "object") return false;
    return ns.state.STAT_KEYS.every(function (k) {
      var v = r[k];
      return typeof v === "number" && isFinite(v) && v >= 0 && v < 1e7;
    });
  }

  api.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || msg.type !== "caveman:record") return false;
    // Only accept messages from this extension's own content scripts/pages.
    if (sender && sender.id && api.runtime.id && sender.id !== api.runtime.id) return false;
    if (!isValidRecord(msg.record)) {
      sendResponse({ ok: false, error: "invalid record" });
      return false;
    }
    var rec = Object.assign({}, msg.record);
    if (rec.site && !ns.sites.byKey(rec.site)) rec.site = null;
    record(rec).then(
      function () { sendResponse({ ok: true }); },
      function (err) { sendResponse({ ok: false, error: String(err) }); }
    );
    return true; // async response
  });

  // ---- Toolbar badge sync ----
  api.storage.onChanged.addListener(function (changes, area) {
    if (area !== "local") return;
    if (changes.enabled || changes.mode || changes.toolbarBadge) refreshBadge();
  });

  refreshBadge();
})();
