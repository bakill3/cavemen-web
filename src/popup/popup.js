// Popup: savings dashboard + settings.
(function () {
  var ns = globalThis.CavemanWeb;
  var api = globalThis.chrome || globalThis.browser;
  var S = ns.state;

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  var state = null;
  var statsScope = "lifetime";
  var customSite = ns.sites.list[0].key;
  var currentSiteKey = null;
  var shownNet = 0;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var DESC_KEY = { lite: "descLite", full: "descFull", ultra: "descUltra", wenyan: "descWenyan" };

  function t(key, vars) {
    return ns.i18n.t((state && state.uiLanguage) || "en", key, vars);
  }

  function save(patch) {
    Object.assign(state, patch);
    return ns.storage.set(patch);
  }

  // ---------- Rendering ----------

  function applyLanguage() {
    document.documentElement.lang = state.uiLanguage || "en";
    $$("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    $$("[data-i18n-aria]").forEach(function (el) {
      el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
    });
    $("#customPrompt").placeholder = t("customPlaceholder");
    $$("input[data-hotkey]").forEach(function (i) { i.placeholder = t("pressCombo"); });
  }

  function renderPower() {
    var on = !!state.enabled;
    $("#enabled").checked = on;
    $("#status-text").textContent = on ? t("statusOn") : t("statusOff");
    document.body.classList.toggle("is-off", !on);
  }

  function animateNumber(el, from, to) {
    if (reduceMotion || from === to) {
      el.textContent = S.formatCompact(to);
      return;
    }
    var start = performance.now();
    var dur = 650;
    function step(now) {
      var p = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = S.formatCompact(from + (to - from) * eased);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function renderStats() {
    var s = (statsScope === "session" ? state.sessionStats : state.stats) || {};
    var net = typeof s.estNetSavedTokens === "number"
      ? s.estNetSavedTokens
      : Math.max(0, (s.estSavedOutputTokens || 0) - (s.instructionTokens || 0));
    animateNumber($("#stat-net"), shownNet, net);
    shownNet = net;
    $("#stat-net").title = String(net);
    $("#stat-prompts").textContent = S.formatCompact(s.promptsEnhanced || 0);
    $("#stat-saved").textContent = S.formatCompact(s.estSavedOutputTokens || 0);
    $("#stat-instr").textContent = S.formatCompact(s.instructionTokens || 0);
    $("#hero-sub").textContent = t("heroSub", { prompts: S.formatCompact(s.promptsEnhanced || 0) });
    $$(".seg-btn").forEach(function (b) {
      var active = b.dataset.scope === statsScope;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });

    var streak = S.streak(state.history);
    var streakEl = $("#streak");
    streakEl.hidden = streak < 2;
    streakEl.textContent = t("streak", { n: streak });
  }

  var SVG_NS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs) {
    var n = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }

  // Smooth path through points (Catmull-Rom converted to cubic Béziers),
  // with control points clamped to the chart so curves never dip below zero.
  function smoothPath(pts, H) {
    if (pts.length < 2) return "";
    var d = "M" + pts[0][0] + "," + pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i];
      var p1 = pts[i];
      var p2 = pts[i + 1];
      var p3 = pts[i + 2] || p2;
      var c1y = Math.min(H, Math.max(0, p1[1] + (p2[1] - p0[1]) / 6));
      var c2y = Math.min(H, Math.max(0, p2[1] - (p3[1] - p1[1]) / 6));
      d += " C" + (p1[0] + (p2[0] - p0[0]) / 6) + "," + c1y + " " +
        (p2[0] - (p3[0] - p1[0]) / 6) + "," + c2y + " " + p2[0] + "," + p2[1];
    }
    return d;
  }

  function renderChart() {
    var chart = $("#chart");
    var days = S.lastNDays(state.history, 14);
    var max = days.reduce(function (m, d) { return Math.max(m, d.net); }, 0);
    var any = days.some(function (d) { return d.prompts > 0; });
    var W = 300, H = 80, top = 8;
    var step = W / (days.length - 1);
    var pts = days.map(function (d, i) {
      var y = max > 0 ? H - (d.net / max) * (H - top) : H - 1;
      return [Math.round(i * step * 10) / 10, Math.round(y * 10) / 10];
    });

    chart.textContent = "";
    var defs = svg("defs");
    var g = svg("linearGradient", { id: "area-grad", x1: "0", y1: "0", x2: "0", y2: "1" });
    g.appendChild(svg("stop", { offset: "0%", style: "stop-color:var(--accent);stop-opacity:.28" }));
    g.appendChild(svg("stop", { offset: "100%", style: "stop-color:var(--accent);stop-opacity:0" }));
    defs.appendChild(g);
    chart.appendChild(defs);

    [0.33, 0.66].forEach(function (f) {
      chart.appendChild(svg("line", { "class": "grid", x1: 0, x2: W, y1: H * f, y2: H * f }));
    });

    if (any) {
      var line = smoothPath(pts, H);
      chart.appendChild(svg("path", { "class": "area", d: line + " L" + W + "," + H + " L0," + H + " Z" }));
      chart.appendChild(svg("path", { "class": "line", d: line }));
      pts.forEach(function (p, i) {
        var d = days[i];
        var hit = svg("rect", { "class": "hit", x: p[0] - step / 2, y: 0, width: step, height: H });
        var title = svg("title");
        title.textContent = t("chartTip", {
          day: d.date.toLocaleDateString(state.uiLanguage || "en", { month: "short", day: "numeric" }),
          prompts: d.prompts,
          net: S.formatCompact(d.net)
        });
        hit.appendChild(title);
        chart.appendChild(hit);
        chart.appendChild(svg("circle", {
          "class": "dot" + (i === pts.length - 1 ? " today" : ""), cx: p[0], cy: p[1], r: 3.5
        }));
      });
    }
    $("#chart-empty").hidden = any;
  }

  function renderMode() {
    $$('input[name="mode"]').forEach(function (r) { r.checked = r.value === state.mode; });
    $("#mode-desc").textContent = t(DESC_KEY[state.mode] || "descFull");
    $("#intensity").setAttribute("data-level", String(S.MODES.indexOf(state.mode) + 1));

    var sample = ns.samples;
    var answer = sample[state.mode] || sample.full;
    var a = $("#sample-a");
    a.textContent = answer;
    a.style.animation = "none";
    void a.offsetWidth;
    a.style.animation = "";
    $("#sample-q").textContent = sample.question;
    $("#sample-tok").textContent = t("sampleTokens", {
      a: ns.tokens.estimate(sample.normal),
      b: ns.tokens.estimate(answer)
    });

    var previewSite = currentSiteKey || customSite;
    var custom = (state.customPrompts[previewSite] || "").trim();
    $("#mode-preview").textContent = ns.prompt.getInstruction(state.mode, custom);
    var note = $("#custom-note");
    note.hidden = !custom;
    if (custom) note.textContent = t("customActive", { site: ns.sites.byKey(previewSite).name });
  }

  function renderSites() {
    var wrap = $("#sites");
    if (!wrap.children.length) {
      ns.sites.list.forEach(function (site) {
        var label = document.createElement("label");
        label.className = "site";
        label.dataset.site = site.key;
        label.innerHTML =
          '<span class="site-dot"></span>' +
          '<span class="site-meta"><span class="site-name"></span><span class="site-count"></span></span>' +
          '<input type="checkbox" class="switch" />';
        var dot = label.querySelector(".site-dot");
        dot.style.background = site.color;
        dot.style.color = site.color;
        label.querySelector(".site-name").textContent = site.name;
        var input = label.querySelector("input");
        input.setAttribute("aria-label", site.name);
        input.addEventListener("change", function () {
          var sites = Object.assign({}, state.sites);
          sites[site.key] = input.checked;
          save({ sites: sites }).then(renderSites);
        });
        wrap.appendChild(label);
      });
    }
    $$(".site").forEach(function (label) {
      var key = label.dataset.site;
      var on = state.sites[key] !== false;
      label.querySelector("input").checked = on;
      label.classList.toggle("off", !on);
      label.classList.toggle("current", key === currentSiteKey);
      var count = (state.siteStats[key] && state.siteStats[key].prompts) || 0;
      label.querySelector(".site-count").textContent =
        key === currentSiteKey ? "● " + t("activeTab") : t("sitePrompts", { n: S.formatCompact(count) });
    });
  }

  function formatBinding(b) {
    if (!b || !b.key) return "—";
    var mac = /Mac|iPhone|iPad/.test(navigator.platform || "");
    var parts = [];
    if (b.ctrl) parts.push(mac ? "⌃" : "Ctrl");
    if (b.alt) parts.push(mac ? "⌥" : "Alt");
    if (b.shift) parts.push(mac ? "⇧" : "Shift");
    if (b.meta) parts.push(mac ? "⌘" : "Win");
    parts.push(b.key.length === 1 ? b.key.toUpperCase() : b.key);
    return parts.join(mac ? " " : " + ");
  }

  function renderSettings() {
    $("#previewBeforeSend").checked = !!state.previewBeforeSend;
    $("#promptPlacement").value = state.promptPlacement || "prepend";
    $("#hotkeys").checked = state.hotkeys !== false;
    $("#showBadge").checked = state.showBadge !== false;
    $("#toolbarBadge").checked = state.toolbarBadge !== false;
    $("#uiLanguage").value = state.uiLanguage || "en";
    $("#debug").checked = !!state.debug;
    $$("input[data-hotkey]").forEach(function (input) {
      if (document.activeElement !== input) {
        input.value = formatBinding(state.hotkeyBindings[input.dataset.hotkey]);
      }
    });

    var select = $("#customSite");
    if (!select.options.length) {
      ns.sites.list.forEach(function (site) {
        var opt = document.createElement("option");
        opt.value = site.key;
        opt.textContent = site.name;
        select.appendChild(opt);
      });
    }
    select.value = customSite;
    var ta = $("#customPrompt");
    if (document.activeElement !== ta) ta.value = state.customPrompts[customSite] || "";
  }

  function render() {
    applyLanguage();
    renderPower();
    renderStats();
    renderChart();
    renderMode();
    renderSites();
    renderSettings();
  }

  // ---------- Events ----------

  function bind() {
    $("#enabled").addEventListener("change", function (e) {
      save({ enabled: e.target.checked }).then(renderPower);
    });

    $$('input[name="mode"]').forEach(function (r) {
      r.addEventListener("change", function (e) {
        if (e.target.checked) save({ mode: e.target.value }).then(renderMode);
      });
    });

    $$(".seg-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        statsScope = b.dataset.scope;
        renderStats();
      });
    });

    $("#resetStats").addEventListener("click", function () {
      if (!window.confirm(t("resetConfirm"))) return;
      var patch = statsScope === "session"
        ? { sessionStats: ns.emptyStats() }
        : { stats: ns.emptyStats(), sessionStats: ns.emptyStats(), history: {}, siteStats: {} };
      save(patch).then(render);
    });

    [
      ["#previewBeforeSend", "previewBeforeSend"],
      ["#hotkeys", "hotkeys"],
      ["#showBadge", "showBadge"],
      ["#toolbarBadge", "toolbarBadge"],
      ["#debug", "debug"]
    ].forEach(function (pair) {
      $(pair[0]).addEventListener("change", function (e) {
        var patch = {};
        patch[pair[1]] = e.target.checked;
        save(patch);
      });
    });

    $("#promptPlacement").addEventListener("change", function (e) { save({ promptPlacement: e.target.value }); });
    $("#uiLanguage").addEventListener("change", function (e) { save({ uiLanguage: e.target.value }).then(render); });

    $("#customSite").addEventListener("change", function (e) {
      customSite = e.target.value;
      $("#customPrompt").value = state.customPrompts[customSite] || "";
      renderMode();
    });

    var customTimer = null;
    $("#customPrompt").addEventListener("input", function (e) {
      var customPrompts = Object.assign({}, state.customPrompts);
      customPrompts[customSite] = e.target.value;
      state.customPrompts = customPrompts;
      renderMode();
      clearTimeout(customTimer);
      customTimer = setTimeout(function () { ns.storage.set({ customPrompts: customPrompts }); }, 250);
    });

    $("#clearCustom").addEventListener("click", function () {
      var customPrompts = Object.assign({}, state.customPrompts);
      customPrompts[customSite] = "";
      $("#customPrompt").value = "";
      save({ customPrompts: customPrompts }).then(renderMode);
    });

    $$("input[data-hotkey]").forEach(function (input) {
      var name = input.dataset.hotkey;
      input.addEventListener("focus", function () { input.value = ""; });
      input.addEventListener("blur", renderSettings);
      input.addEventListener("keydown", function (e) {
        if (e.key === "Tab") return;
        e.preventDefault();
        if (e.key === "Escape") { input.blur(); return; }
        if (["Control", "Shift", "Alt", "Meta"].indexOf(e.key) !== -1) return;
        // Require Ctrl/Alt/Meta so a binding can't swallow normal typing.
        if (!e.ctrlKey && !e.altKey && !e.metaKey) return;
        var bindings = Object.assign({}, state.hotkeyBindings);
        bindings[name] = {
          ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey,
          key: String(e.key).toLowerCase()
        };
        save({ hotkeyBindings: bindings }).then(function () { input.blur(); });
      });
    });

    $$("[data-hotkey-reset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var name = btn.dataset.hotkeyReset;
        var bindings = Object.assign({}, state.hotkeyBindings);
        bindings[name] = Object.assign({}, ns.defaults.hotkeyBindings[name]);
        save({ hotkeyBindings: bindings }).then(renderSettings);
      });
    });

    $("#exportBtn").addEventListener("click", function () {
      var blob = new Blob([JSON.stringify(S.exportSettings(state), null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "caveman-web-settings.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });

    $("#importBtn").addEventListener("click", function () { $("#importFile").click(); });
    $("#importFile").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var msg = $("#import-msg");
      file.text().then(function (txt) {
        var parsed = null;
        try { parsed = JSON.parse(txt); } catch (_) { parsed = null; }
        var clean = parsed && parsed.app === "caveman-web" ? S.sanitizeImport(parsed) : null;
        if (!clean) throw new Error("invalid");
        return save(clean).then(function () {
          state = S.withDefaults(state);
          render();
          msg.textContent = t("imported");
        });
      }).catch(function () {
        msg.textContent = t("importFailed");
      }).then(function () {
        msg.hidden = false;
        e.target.value = "";
      });
    });

    $("#openWelcome").addEventListener("click", function (e) {
      e.preventDefault();
      api.tabs.create({ url: api.runtime.getURL("src/welcome/welcome.html") });
      window.close();
    });
  }

  // Which supported site is the active tab on? Needs no extra permission:
  // tab URLs are visible for hosts we already have host access to.
  function detectCurrentSite() {
    return new Promise(function (resolve) {
      try {
        api.tabs.query({ active: true, currentWindow: true }, function (tabs) {
          var url = tabs && tabs[0] && tabs[0].url;
          if (!url) return resolve(null);
          try {
            var site = ns.sites.forHost(new URL(url).hostname);
            resolve(site ? site.key : null);
          } catch (_) { resolve(null); }
        });
      } catch (_) { resolve(null); }
    });
  }

  ns.storage.onChanged(function (changes) {
    if (!state) return;
    var patch = {};
    Object.keys(changes).forEach(function (k) { patch[k] = changes[k].newValue; });
    state = S.withDefaults(Object.assign({}, state, patch));
    render();
  });

  (async function init() {
    var manifest = api.runtime.getManifest ? api.runtime.getManifest() : null;
    if (manifest) $("#version").textContent = "v" + manifest.version;
    state = S.withDefaults(await ns.storage.getAll());
    currentSiteKey = await detectCurrentSite();
    if (currentSiteKey) customSite = currentSiteKey;
    render();
    bind();
  })();
})();
