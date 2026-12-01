// Welcome page: animated demo, mode picker wired to real settings, site list.
(function () {
  var ns = globalThis.CavemanWeb;
  var api = globalThis.chrome || globalThis.browser;
  var samples = ns.samples;
  var est = ns.tokens.estimate;
  var $ = function (s) { return document.querySelector(s); };
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var LABELS = { lite: "Lite", full: "Full", ultra: "Ultra", wenyan: "Wenyan" };

  // ---------- Mode picker ----------

  function renderCompare(mode) {
    document.querySelectorAll(".mode-tabs button").forEach(function (b) {
      b.setAttribute("aria-checked", String(b.dataset.mode === mode));
      b.tabIndex = b.dataset.mode === mode ? 0 : -1;
    });
    var normalTok = est(samples.normal);
    var modeTok = est(samples[mode]);
    $("#cmp-normal").textContent = samples.normal;
    $("#cmp-normal-tok").textContent = "~" + normalTok + " tok";
    $("#cmp-mode").textContent = samples[mode];
    $("#cmp-mode-label").textContent = LABELS[mode];
    $("#cmp-mode-tok").textContent = "~" + modeTok + " tok  −" +
      Math.round((1 - modeTok / normalTok) * 100) + "%";
    $("#cmp-instr").textContent = ns.prompt.getInstruction(mode);
  }

  function bindModes() {
    var buttons = Array.prototype.slice.call(document.querySelectorAll(".mode-tabs button"));
    buttons.forEach(function (b, i) {
      b.addEventListener("click", function () {
        renderCompare(b.dataset.mode);
        ns.storage.set({ mode: b.dataset.mode });
      });
      b.addEventListener("keydown", function (e) {
        var d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1
          : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        var next = buttons[(i + d + buttons.length) % buttons.length];
        next.focus();
        next.click();
      });
    });
  }

  // ---------- Sites ----------

  function renderSites() {
    var grid = $("#site-grid");
    ns.sites.list.forEach(function (s) {
      var a = document.createElement("a");
      a.href = s.url;
      a.target = "_blank";
      a.rel = "noopener";
      var dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = s.color;
      dot.style.color = s.color;
      var text = document.createElement("span");
      text.textContent = s.name;
      var host = document.createElement("small");
      host.textContent = s.hosts[0];
      text.appendChild(host);
      a.appendChild(dot);
      a.appendChild(text);
      grid.appendChild(a);
    });
  }

  // ---------- Hero demo loop ----------

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  var demoModes = ["full", "ultra", "lite", "wenyan"];

  async function typeInto(el, text, perChar) {
    el.textContent = "";
    el.classList.add("cursor");
    for (var i = 0; i < text.length; i++) {
      el.textContent += text[i];
      if (i % 2 === 0) await sleep(perChar);
    }
    el.classList.remove("cursor");
  }

  function setMeter(tokens, max) {
    $("#demo-bar").style.width = Math.min(100, (tokens / max) * 100) + "%";
    $("#demo-count").textContent = tokens + " tok";
  }

  async function demoLoop() {
    var longEl = $("#demo-long");
    var shortEl = $("#demo-short");
    var tag = $("#demo-tag");
    var max = est(samples.normal);

    if (reduceMotion) {
      tag.classList.add("on");
      longEl.classList.add("gone");
      shortEl.textContent = samples.full;
      setMeter(est(samples.full), max);
      return;
    }

    for (var round = 0; ; round++) {
      var mode = demoModes[round % demoModes.length];
      // 1. Plain reply streams in.
      tag.classList.remove("on");
      shortEl.textContent = "";
      longEl.classList.remove("gone");
      longEl.textContent = "";
      setMeter(0, max);
      var words = samples.normal.split(" ");
      for (var i = 0; i < words.length; i++) {
        longEl.textContent += (i ? " " : "") + words[i];
        setMeter(est(longEl.textContent), max);
        await sleep(45);
      }
      await sleep(900);
      // 2. Caveman tag slides in; long reply collapses; short one types out.
      tag.textContent = "[Caveman " + mode + "]";
      tag.classList.add("on");
      await sleep(500);
      longEl.classList.add("gone");
      await sleep(450);
      await typeInto(shortEl, samples[mode], 18);
      setMeter(est(samples[mode]), max);
      await sleep(3200);
    }
  }

  // ---------- Boot ----------

  (async function init() {
    var state = ns.state.withDefaults(await ns.storage.getAll());
    try {
      $("#ver").textContent = "v" + api.runtime.getManifest().version;
    } catch (_) { /* not in extension context */ }
    bindModes();
    renderCompare(state.mode || "full");
    renderSites();
    demoLoop();
  })();
})();
