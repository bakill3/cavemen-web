// Pure state helpers shared by the service worker, content script and popup.
// No I/O here, so everything in this file is unit-tested in Node.
(function () {
  var ns = globalThis.CavemanWeb = globalThis.CavemanWeb || {};

  var HISTORY_DAYS = 30;
  var MODES = ["lite", "full", "ultra", "wenyan"];
  var STAT_KEYS = [
    "promptsEnhanced",
    "instructionTokens",
    "userPromptTokens",
    "estSavedOutputTokens",
    "estNetSavedTokens"
  ];

  function clone(v) {
    return v == null ? v : JSON.parse(JSON.stringify(v));
  }

  function isObj(v) {
    return v != null && typeof v === "object" && !Array.isArray(v);
  }

  function mergeShallow(base, over) {
    return Object.assign({}, clone(base), isObj(over) ? over : {});
  }

  // Merge stored values over defaults. Nested maps merge one level deep so a
  // site added in a newer version shows up enabled for existing users.
  function withDefaults(stored) {
    var d = ns.defaults;
    var s = isObj(stored) ? stored : {};
    var merged = Object.assign({}, clone(d), s);
    merged.sites = mergeShallow(d.sites, s.sites);
    merged.customPrompts = mergeShallow(d.customPrompts, s.customPrompts);
    merged.stats = mergeShallow(d.stats, s.stats);
    merged.sessionStats = mergeShallow(d.sessionStats, s.sessionStats);
    merged.hotkeyBindings = mergeShallow(d.hotkeyBindings, s.hotkeyBindings);
    merged.history = isObj(s.history) ? clone(s.history) : {};
    merged.siteStats = isObj(s.siteStats) ? clone(s.siteStats) : {};
    if (MODES.indexOf(merged.mode) === -1) merged.mode = d.mode;
    if (merged.promptPlacement !== "append") merged.promptPlacement = "prepend";
    return merged;
  }

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  // Local calendar day, so "today" matches the user's wall clock.
  function dayKey(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  // Turn one send into numeric deltas. Text is used for estimation only and
  // is never part of the returned record.
  function computeRecord(userText, instruction, mode, site) {
    var t = ns.tokens;
    var userTok = t.estimate(userText);
    var instrTok = t.estimate(instruction);
    var savedTok = Math.round(userTok * t.savingPct(mode));
    return {
      site: site || null,
      mode: MODES.indexOf(mode) === -1 ? "full" : mode,
      promptsEnhanced: 1,
      instructionTokens: instrTok,
      userPromptTokens: userTok,
      estSavedOutputTokens: savedTok,
      estNetSavedTokens: Math.max(0, savedTok - instrTok)
    };
  }

  function addStats(base, rec) {
    var out = Object.assign(ns.emptyStats(), base || {});
    STAT_KEYS.forEach(function (k) {
      var n = Number(rec[k]) || 0;
      out[k] = (Number(out[k]) || 0) + n;
    });
    return out;
  }

  function pruneHistory(history, now) {
    var cutoff = new Date((now || new Date()).getTime());
    cutoff.setDate(cutoff.getDate() - (HISTORY_DAYS - 1));
    var cutoffKey = dayKey(cutoff);
    var out = {};
    Object.keys(history || {}).forEach(function (k) {
      if (k >= cutoffKey) out[k] = history[k];
    });
    return out;
  }

  // Returns the storage patch for one record. Caller decides how to persist.
  function applyRecord(state, rec, now) {
    var s = withDefaults(state);
    var key = dayKey(now);
    var history = pruneHistory(s.history, now);
    var day = history[key] || { prompts: 0, saved: 0, net: 0 };
    history[key] = {
      prompts: (day.prompts || 0) + 1,
      saved: (day.saved || 0) + (rec.estSavedOutputTokens || 0),
      net: (day.net || 0) + (rec.estNetSavedTokens || 0)
    };

    var siteStats = s.siteStats;
    if (rec.site) {
      var cur = siteStats[rec.site] || { prompts: 0, net: 0 };
      siteStats[rec.site] = {
        prompts: (cur.prompts || 0) + 1,
        net: (cur.net || 0) + (rec.estNetSavedTokens || 0)
      };
    }

    return {
      stats: addStats(s.stats, rec),
      sessionStats: addStats(s.sessionStats, rec),
      history: history,
      siteStats: siteStats
    };
  }

  // Oldest-first array of the last `n` days, zero-filled.
  function lastNDays(history, n, now) {
    var out = [];
    var end = now || new Date();
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
      var k = dayKey(d);
      var v = (history && history[k]) || {};
      out.push({ day: k, date: d, prompts: v.prompts || 0, saved: v.saved || 0, net: v.net || 0 });
    }
    return out;
  }

  // Consecutive days with at least one enhanced prompt, ending today (or
  // yesterday, so the streak doesn't look broken first thing in the morning).
  function streak(history, now) {
    var days = lastNDays(history, HISTORY_DAYS, now);
    var i = days.length - 1;
    if (!days[i].prompts) i--;
    var count = 0;
    for (; i >= 0 && days[i].prompts > 0; i--) count++;
    return count;
  }

  function nextMode(mode) {
    var i = MODES.indexOf(mode);
    return MODES[(i + 1) % MODES.length];
  }

  // Compact human number: 950, 1.2k, 34k, 1.5M.
  function formatCompact(n) {
    n = Number(n) || 0;
    var abs = Math.abs(n);
    if (abs < 1000) return String(Math.round(n));
    if (abs < 10000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    if (abs < 1e6) return Math.round(n / 1000) + "k";
    return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  }

  // Validates an imported settings file. Only known keys with the right
  // primitive types make it through; counters are never imported.
  function sanitizeImport(obj) {
    if (!isObj(obj)) return null;
    var d = ns.defaults;
    var out = {};
    ["enabled", "previewBeforeSend", "hotkeys", "showBadge", "toolbarBadge", "debug"].forEach(function (k) {
      if (typeof obj[k] === "boolean") out[k] = obj[k];
    });
    if (MODES.indexOf(obj.mode) !== -1) out.mode = obj.mode;
    if (obj.promptPlacement === "prepend" || obj.promptPlacement === "append") {
      out.promptPlacement = obj.promptPlacement;
    }
    if (typeof obj.uiLanguage === "string" && /^[a-z]{2}$/.test(obj.uiLanguage)) {
      out.uiLanguage = obj.uiLanguage;
    }
    if (isObj(obj.sites)) {
      out.sites = {};
      Object.keys(d.sites).forEach(function (k) {
        out.sites[k] = obj.sites[k] !== false;
      });
    }
    if (isObj(obj.customPrompts)) {
      out.customPrompts = {};
      Object.keys(d.customPrompts).forEach(function (k) {
        var v = obj.customPrompts[k];
        out.customPrompts[k] = typeof v === "string" ? v.slice(0, 4000) : "";
      });
    }
    if (isObj(obj.hotkeyBindings)) {
      out.hotkeyBindings = {};
      ["cycle", "toggle"].forEach(function (name) {
        var b = obj.hotkeyBindings[name];
        if (isObj(b) && typeof b.key === "string" && b.key.length <= 20) {
          out.hotkeyBindings[name] = {
            ctrl: !!b.ctrl, shift: !!b.shift, alt: !!b.alt, meta: !!b.meta, key: b.key.toLowerCase()
          };
        } else {
          out.hotkeyBindings[name] = clone(d.hotkeyBindings[name]);
        }
      });
    }
    return out;
  }

  var EXPORT_KEYS = [
    "enabled", "mode", "promptPlacement", "previewBeforeSend", "hotkeys",
    "hotkeyBindings", "showBadge", "toolbarBadge", "uiLanguage", "sites", "customPrompts"
  ];

  function exportSettings(state) {
    var out = { app: "caveman-web", version: 1 };
    EXPORT_KEYS.forEach(function (k) { out[k] = clone(state[k]); });
    return out;
  }

  ns.state = {
    HISTORY_DAYS: HISTORY_DAYS,
    MODES: MODES,
    STAT_KEYS: STAT_KEYS,
    withDefaults: withDefaults,
    dayKey: dayKey,
    computeRecord: computeRecord,
    applyRecord: applyRecord,
    pruneHistory: pruneHistory,
    lastNDays: lastNDays,
    streak: streak,
    nextMode: nextMode,
    formatCompact: formatCompact,
    sanitizeImport: sanitizeImport,
    exportSettings: exportSettings
  };
})();
