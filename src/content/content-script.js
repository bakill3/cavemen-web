// Main content script. It only touches the active editor and local counters.
(function () {
  var ns = globalThis.CavemanWeb;
  if (!ns) return;

  var state = null;
  var processing = false;
  var debugFromUrl = false;
  var previewEl = null;
  var pendingPreview = null;
  var toastEl = null;
  var toastTimer = null;

  try {
    debugFromUrl = /[?&]caveman-debug=1\b/.test(location.search);
  } catch (_) { /* opaque origin */ }

  function isDebug() {
    if (debugFromUrl) return true;
    return !!(state && state.debug);
  }

  function dlog() {
    if (!isDebug()) return;
    var args = Array.prototype.slice.call(arguments);
    args.unshift("[Caveman Web]");
    // eslint-disable-next-line no-console
    console.log.apply(console, args);
  }

  function dwarn() {
    var args = Array.prototype.slice.call(arguments);
    args.unshift("[Caveman Web]");
    // eslint-disable-next-line no-console
    console.warn.apply(console, args);
  }

  function withDefaults(obj) {
    var d = ns.defaults;
    var merged = Object.assign({}, d, obj || {});
    merged.sites = Object.assign({}, d.sites, (obj && obj.sites) || {});
    merged.customPrompts = Object.assign({}, d.customPrompts, (obj && obj.customPrompts) || {});
    merged.stats = Object.assign({}, d.stats, (obj && obj.stats) || {});
    merged.sessionStats = Object.assign({}, d.sessionStats, (obj && obj.sessionStats) || {});
    merged.hotkeyBindings = Object.assign({}, d.hotkeyBindings, (obj && obj.hotkeyBindings) || {});
    return merged;
  }

  async function loadState() {
    var raw = await ns.storage.getAll();
    state = withDefaults(raw);
  }

  function activeAdapter() {
    var a = ns.adapters.pickAdapter();
    if (!a || a.key === "generic") return null;
    return a;
  }

  function siteEnabled(adapter) {
    if (!state || !state.enabled) return false;
    if (!adapter) return false;
    return state.sites[adapter.key] !== false;
  }

  function updateBadge() {
    var adapter = ns.adapters.pickAdapter();
    if (state && state.enabled && state.showBadge && siteEnabled(adapter)) {
      ns.badge.show(state.mode);
    } else {
      ns.badge.hide();
    }
  }

  function bumpKey(map, key, n) {
    map[key] = (map[key] || 0) + n;
  }

  async function bumpStats(userText, instruction) {
    var userTok = ns.tokens.estimate(userText);
    var instrTok = ns.tokens.estimate(instruction);
    var savedTok = Math.round(userTok * ns.tokens.savingPct(state.mode));
    var net = Math.max(0, savedTok - instrTok);

    var stats = Object.assign({}, state.stats);
    bumpKey(stats, "promptsEnhanced", 1);
    bumpKey(stats, "instructionTokens", instrTok);
    bumpKey(stats, "userPromptTokens", userTok);
    bumpKey(stats, "estSavedOutputTokens", savedTok);
    bumpKey(stats, "estNetSavedTokens", net);

    var session = Object.assign({}, state.sessionStats);
    bumpKey(session, "promptsEnhanced", 1);
    bumpKey(session, "instructionTokens", instrTok);
    bumpKey(session, "userPromptTokens", userTok);
    bumpKey(session, "estSavedOutputTokens", savedTok);
    bumpKey(session, "estNetSavedTokens", net);

    state.stats = stats;
    state.sessionStats = session;
    await ns.storage.set({ stats: stats, sessionStats: session });
  }

  function customPromptFor(adapter) {
    if (!adapter || !state || !state.customPrompts) return "";
    return state.customPrompts[adapter.key] || "";
  }

  function buildPrompt(adapter, userText) {
    return ns.prompt.build(state.mode, userText, {
      customPrompt: customPromptFor(adapter),
      placement: state.promptPlacement
    });
  }

  function currentInstruction(adapter) {
    return ns.prompt.getInstruction(state.mode, customPromptFor(adapter));
  }

  async function injectIntoEditor(adapter, editor, overrideText) {
    var current = (adapter.getEditorText(editor) || "").trim();
    if (!current) return false;
    if (ns.prompt.hasMarker(current)) {
      dlog("skip injection: marker already present");
      return false;
    }
    var built = overrideText || buildPrompt(adapter, current);
    adapter.setEditorText(editor, built);
    await bumpStats(current, currentInstruction(adapter));
    dlog("injected", { adapter: adapter.key, mode: state.mode, chars: current.length });
    return true;
  }

  function eventInsideEditor(e, editor) {
    if (!editor) return false;
    var t = e.target;
    if (!t) return false;
    return editor === t || (editor.contains && editor.contains(t));
  }

  function closePreview() {
    if (previewEl && previewEl.parentNode) previewEl.parentNode.removeChild(previewEl);
    previewEl = null;
    pendingPreview = null;
  }

  // Build a diff of the rendered prompt vs. user text. Returns an array of
  // segments tagged "add" (instruction Caveman injects) or "same" (user text).
  function diffSegments(built, userText) {
    var idx = built.indexOf(userText);
    if (idx < 0 || !userText) {
      return [{ type: "add", text: built }];
    }
    var parts = [];
    if (idx > 0) parts.push({ type: "add", text: built.slice(0, idx) });
    parts.push({ type: "same", text: userText });
    var tailStart = idx + userText.length;
    if (tailStart < built.length) parts.push({ type: "add", text: built.slice(tailStart) });
    return parts;
  }

  function renderDiff(container, segments) {
    container.textContent = "";
    segments.forEach(function (seg) {
      var span = document.createElement("span");
      span.className = seg.type === "add" ? "caveman-web-diff-add" : "caveman-web-diff-same";
      span.textContent = seg.text;
      container.appendChild(span);
    });
  }

  function showPreview(adapter, editor, text) {
    closePreview();
    pendingPreview = { adapter: adapter, editor: editor, original: text };

    previewEl = document.createElement("div");
    previewEl.id = "caveman-web-preview";
    previewEl.innerHTML =
      '<div class="caveman-web-preview-head">' +
        '<strong>Caveman draft</strong>' +
        '<span class="caveman-web-preview-mode" data-caveman-mode></span>' +
        '<button type="button" data-caveman-close aria-label="Close">x</button>' +
      '</div>' +
      '<label class="caveman-web-preview-label">Diff (green = Caveman instruction)</label>' +
      '<div class="caveman-web-preview-diff" data-caveman-diff></div>' +
      '<details class="caveman-web-preview-advanced">' +
        '<summary>Edit before send</summary>' +
        '<textarea data-caveman-enhanced spellcheck="false"></textarea>' +
      '</details>' +
      '<div class="caveman-web-preview-actions">' +
        '<button type="button" data-caveman-cancel>Cancel</button>' +
        '<button type="button" data-caveman-send-original>Send original</button>' +
        '<button type="button" data-caveman-send class="primary">Send enhanced</button>' +
      '</div>';

    previewEl.querySelector("[data-caveman-mode]").textContent = String(state.mode || "full").toUpperCase();
    var built = buildPrompt(adapter, text);
    renderDiff(previewEl.querySelector("[data-caveman-diff]"), diffSegments(built, text));
    var textarea = previewEl.querySelector("[data-caveman-enhanced]");
    textarea.value = built;
    textarea.addEventListener("input", function () {
      // When the user edits, rerender diff against the edited prompt.
      renderDiff(previewEl.querySelector("[data-caveman-diff]"), diffSegments(textarea.value, text));
    });

    function sendWith(value, opts) {
      if (!pendingPreview) return;
      processing = true;
      var ad = pendingPreview.adapter;
      var ed = pendingPreview.editor;
      var bumped = !!(opts && opts.bumpStats);
      (async function () {
        try {
          var current = (ad.getEditorText(ed) || "").trim();
          if (current && !ns.prompt.hasMarker(current)) {
            ad.setEditorText(ed, value);
            if (bumped) await bumpStats(text, currentInstruction(ad));
          }
          closePreview();
          await new Promise(function (r) { requestAnimationFrame(function () { r(); }); });
          var btn = ad.findSendButton();
          if (btn) ad.submit(btn);
        } finally {
          setTimeout(function () { processing = false; }, 250);
        }
      })();
    }

    previewEl.querySelector("[data-caveman-close]").addEventListener("click", closePreview);
    previewEl.querySelector("[data-caveman-cancel]").addEventListener("click", closePreview);
    previewEl.querySelector("[data-caveman-send]").addEventListener("click", function () {
      sendWith(textarea.value, { bumpStats: true });
    });
    previewEl.querySelector("[data-caveman-send-original]").addEventListener("click", function () {
      sendWith(text, { bumpStats: false });
    });

    document.documentElement.appendChild(previewEl);
    textarea.focus();
  }

  function maybePreview(adapter, editor, text) {
    if (!state.previewBeforeSend) return false;
    showPreview(adapter, editor, text);
    return true;
  }

  function showToast(message) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "caveman-web-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.documentElement.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add("visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (toastEl) toastEl.classList.remove("visible");
    }, 1600);
  }

  function bindingMatches(binding, e) {
    if (!binding || !binding.key) return false;
    if (!!binding.ctrl !== !!e.ctrlKey) return false;
    if (!!binding.shift !== !!e.shiftKey) return false;
    if (!!binding.alt !== !!e.altKey) return false;
    if (!!binding.meta !== !!e.metaKey) return false;
    return String(e.key).toLowerCase() === String(binding.key).toLowerCase();
  }

  async function handleHotkey(e) {
    if (!state || !state.hotkeys) return false;
    var bindings = state.hotkeyBindings || ns.defaults.hotkeyBindings;
    if (bindingMatches(bindings.cycle, e)) {
      e.preventDefault();
      await cycleMode({ showToast: true });
      return true;
    }
    if (bindingMatches(bindings.toggle, e)) {
      e.preventDefault();
      state.enabled = !state.enabled;
      await ns.storage.set({ enabled: state.enabled });
      updateBadge();
      showToast("Caveman " + (state.enabled ? "ON" : "OFF"));
      return true;
    }
    return false;
  }

  async function handleKeyDown(e) {
    if (await handleHotkey(e)) return;

    if (processing) return;
    if (!state || !state.enabled) return;
    if (e.key !== "Enter") return;
    if (e.shiftKey || e.altKey) return;          // newline / soft breaks
    if (e.isComposing || e.keyCode === 229) return; // IME composition
    var adapter = activeAdapter();
    if (!siteEnabled(adapter)) return;
    var editor = adapter.findEditor();
    if (!editor) {
      dwarn("editor not found on Enter; site DOM may have changed", adapter.key);
      return;
    }
    if (!eventInsideEditor(e, editor)) return;
    var text = (adapter.getEditorText(editor) || "").trim();
    if (!text) return;
    if (ns.prompt.hasMarker(text)) {
      dlog("Enter: marker present, letting site handle send");
      return; // do NOT preventDefault - let site send the already-marked text
    }

    processing = true;
    e.preventDefault();
    e.stopImmediatePropagation();

    try {
      if (maybePreview(adapter, editor, text)) return;
      await injectIntoEditor(adapter, editor);
      await new Promise(function (r) { requestAnimationFrame(function () { r(); }); });
      var btn = adapter.findSendButton();
      if (btn) {
        adapter.submit(btn);
      } else {
        dwarn("send button not found after Enter inject; user may need to click manually", adapter.key);
      }
    } finally {
      setTimeout(function () { processing = false; }, 250);
    }
  }

  async function handleClick(e) {
    if (processing) return;
    if (!state || !state.enabled) return;
    var adapter = activeAdapter();
    if (!siteEnabled(adapter)) return;
    var clicked = e.target && e.target.closest ? e.target.closest('button, [role="button"]') : null;
    if (!clicked) return; // not a button click - let it pass
    var sendBtn = adapter.findSendButton();
    if (!sendBtn) return; // can't identify send, so leave it alone
    if (clicked !== sendBtn && !sendBtn.contains(clicked) && !clicked.contains(sendBtn)) return;

    var editor = adapter.findEditor();
    if (!editor) {
      dwarn("editor not found on send click", adapter.key);
      return;
    }
    var text = (adapter.getEditorText(editor) || "").trim();
    if (!text) return;
    if (ns.prompt.hasMarker(text)) {
      dlog("click: marker present, letting site send");
      return;
    }

    processing = true;
    e.preventDefault();
    e.stopImmediatePropagation();

    try {
      if (maybePreview(adapter, editor, text)) return;
      await injectIntoEditor(adapter, editor);
      await new Promise(function (r) { requestAnimationFrame(function () { r(); }); });
      var fresh = adapter.findSendButton();
      if (fresh) adapter.submit(fresh);
    } finally {
      setTimeout(function () { processing = false; }, 250);
    }
  }

  async function cycleMode(opts) {
    var order = ["lite", "full", "ultra", "wenyan"];
    var i = order.indexOf(state.mode);
    var next = order[(i + 1) % order.length];
    state.mode = next;
    await ns.storage.set({ mode: next });
    updateBadge();
    dlog("mode cycled to", next);
    if (opts && opts.showToast) showToast("Caveman: " + String(next).toUpperCase());
  }

  function attachListeners() {
    document.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("click", handleClick, true);
    window.addEventListener("caveman:cycle-mode", function () {
      cycleMode({ showToast: true });
    });
  }

  ns.storage.onChanged(function (changes) {
    if (!state) return;
    Object.keys(changes).forEach(function (k) {
      state[k] = changes[k].newValue;
    });
    if (!state.sites) state.sites = ns.defaults.sites;
    if (!state.customPrompts) state.customPrompts = ns.defaults.customPrompts;
    if (!state.stats) state.stats = ns.defaults.stats;
    if (!state.sessionStats) state.sessionStats = ns.defaults.sessionStats;
    if (!state.hotkeyBindings) state.hotkeyBindings = ns.defaults.hotkeyBindings;
    updateBadge();
  });

  (async function () {
    try {
      await loadState();
      var adapter = ns.adapters.pickAdapter();
      dlog("init", {
        adapter: adapter && adapter.key,
        enabled: state.enabled,
        mode: state.mode,
        host: location.hostname
      });
      attachListeners();
      updateBadge();
      // Keep the badge in sync as SPA frames mount / unmount the editor.
      ns.adapters.createDomWatcher(updateBadge);
    } catch (err) {
      dwarn("init failed", err);
    }
  })();
})();
