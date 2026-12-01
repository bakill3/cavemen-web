// Main content script. Touches only the active prompt editor and asks the
// service worker to bump numeric counters. Never reads chat history.
(function () {
  var ns = globalThis.CavemanWeb;
  if (!ns || ns.__contentLoaded) return;
  ns.__contentLoaded = true;

  var api = globalThis.chrome || globalThis.browser;
  var state = null;
  // submitting: true only while our own synthetic send click is dispatched,
  //   so handleClick can ignore it. Synchronous, never left on.
  // busy: an injected send is in flight. Enter / send clicks arriving then
  //   are swallowed instead of falling through to the site without Caveman.
  var submitting = false;
  var busy = false;
  var debugFromUrl = false;
  var previewEl = null;
  var pendingPreview = null;
  var lastFocus = null;
  var toastEl = null;
  var toastTimer = null;

  try {
    debugFromUrl = /[?&]caveman-debug=1\b/.test(location.search);
  } catch (_) { /* opaque origin */ }

  // ---------- Logging ----------

  function isDebug() {
    return debugFromUrl || !!(state && state.debug);
  }

  function dlog() {
    if (!isDebug()) return;
    var args = Array.prototype.slice.call(arguments);
    args.unshift("[Caveman Web]");
    console.log.apply(console, args);
  }

  function dwarn() {
    var args = Array.prototype.slice.call(arguments);
    args.unshift("[Caveman Web]");
    console.warn.apply(console, args);
  }

  // After the extension is reloaded/updated, this orphaned script loses its
  // runtime. Detect that and go quiet instead of throwing on every keypress.
  function contextAlive() {
    try {
      return !!(api && api.runtime && api.runtime.id);
    } catch (_) {
      return false;
    }
  }

  // ---------- State ----------

  async function loadState() {
    state = ns.state.withDefaults(await ns.storage.getAll());
  }

  function activeAdapter() {
    return ns.adapters.pickAdapter();
  }

  function siteEnabled(adapter) {
    if (!state || !state.enabled || !adapter) return false;
    return state.sites[adapter.key] !== false;
  }

  function updateBadge() {
    var adapter = activeAdapter();
    if (state && state.showBadge && adapter && state.sites[adapter.key] !== false) {
      ns.badge.show(state.mode, state.enabled);
    } else {
      ns.badge.hide();
    }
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

  // ---------- Stats ----------

  // The service worker serializes writes so concurrent tabs don't clobber
  // each other. If it can't be reached, fall back to a local write.
  async function recordSend(adapter, userText) {
    var rec = ns.state.computeRecord(userText, currentInstruction(adapter), state.mode, adapter.key);
    ns.badge.flash("−" + ns.state.formatCompact(rec.estNetSavedTokens) + " tok");
    if (!contextAlive()) return;
    try {
      var res = await api.runtime.sendMessage({ type: "caveman:record", record: rec });
      if (res && res.ok) return;
      throw new Error((res && res.error) || "no response");
    } catch (err) {
      dlog("record via worker failed, writing locally", err);
      try {
        var fresh = await ns.storage.getAll();
        await ns.storage.set(ns.state.applyRecord(fresh, rec, new Date()));
      } catch (_) { /* context gone */ }
    }
  }

  // ---------- Injection + submit ----------

  function nextFrame() {
    return new Promise(function (r) { requestAnimationFrame(function () { r(); }); });
  }

  // Frameworks often keep the send button disabled for a frame or two after
  // programmatic input. Poll briefly instead of giving up on the first miss.
  async function submitWhenReady(adapter, editor) {
    var deadline = Date.now() + 800;
    while (Date.now() < deadline) {
      await nextFrame();
      var btn = adapter.findSendButton(editor);
      if (btn && ns.adapters.isEnabledButton(btn)) {
        submitting = true;
        try { adapter.submit(btn); } finally { submitting = false; }
        return true;
      }
    }
    dwarn("send button not found or stayed disabled; press send manually", adapter.key);
    return false;
  }

  async function injectAndSend(adapter, editor, text, overrideText, opts) {
    var current = (adapter.getEditorText(editor) || "").trim();
    if (current && !ns.prompt.hasMarker(current)) {
      adapter.setEditorText(editor, overrideText || buildPrompt(adapter, text));
      if (!opts || opts.record !== false) recordSend(adapter, text);
      dlog("injected", { adapter: adapter.key, mode: state.mode, chars: text.length });
    }
    await submitWhenReady(adapter, editor);
  }

  function eventInsideEditor(e, editor) {
    var t = e.target;
    if (!editor || !t) return false;
    return editor === t || (editor.contains && editor.contains(t));
  }

  // Shared gate for Enter and send-click. Returns {adapter, editor, text} when
  // we should take over this send, null to let the site handle it.
  function claimSend(e, requireInsideEditor) {
    if (!state || !state.enabled || !contextAlive()) return null;
    var adapter = activeAdapter();
    if (!siteEnabled(adapter)) return null;
    var editor = adapter.findEditor();
    if (!editor) {
      dwarn("editor not found; site DOM may have changed", adapter.key);
      return null;
    }
    if (requireInsideEditor && !eventInsideEditor(e, editor)) return null;
    var text = (adapter.getEditorText(editor) || "").trim();
    if (!text) return null;
    if (ns.prompt.hasMarker(text)) {
      dlog("marker already present; letting the site send as-is");
      return null;
    }
    return { adapter: adapter, editor: editor, text: text };
  }

  function swallow(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  async function takeOver(e, claim) {
    swallow(e);
    if (state.previewBeforeSend) {
      showPreview(claim.adapter, claim.editor, claim.text);
      return;
    }
    busy = true;
    try {
      await injectAndSend(claim.adapter, claim.editor, claim.text);
    } finally {
      busy = false;
    }
  }

  // ---------- Hotkeys ----------

  function bindingMatches(binding, e) {
    if (!binding || !binding.key) return false;
    if (!!binding.ctrl !== !!e.ctrlKey) return false;
    if (!!binding.shift !== !!e.shiftKey) return false;
    if (!!binding.alt !== !!e.altKey) return false;
    if (!!binding.meta !== !!e.metaKey) return false;
    return String(e.key).toLowerCase() === String(binding.key).toLowerCase();
  }

  // Synchronous on purpose: preventDefault must run inside the dispatch.
  function handleHotkey(e) {
    if (!state || !state.hotkeys) return false;
    var bindings = state.hotkeyBindings || ns.defaults.hotkeyBindings;
    if (bindingMatches(bindings.cycle, e)) {
      e.preventDefault();
      e.stopPropagation();
      cycleMode();
      return true;
    }
    if (bindingMatches(bindings.toggle, e)) {
      e.preventDefault();
      e.stopPropagation();
      toggleEnabled();
      return true;
    }
    return false;
  }

  function cycleMode() {
    var next = ns.state.nextMode(state.mode);
    state.mode = next;
    updateBadge();
    showToast("Caveman · " + next.charAt(0).toUpperCase() + next.slice(1));
    ns.storage.set({ mode: next });
    dlog("mode ->", next);
  }

  function toggleEnabled() {
    state.enabled = !state.enabled;
    updateBadge();
    showToast("Caveman " + (state.enabled ? "on" : "off"));
    ns.storage.set({ enabled: state.enabled });
  }

  // ---------- Event handlers ----------

  function handleKeyDown(e) {
    if (previewEl) return; // the preview panel owns the keyboard
    if (handleHotkey(e)) return;
    if (e.key !== "Enter" || e.shiftKey || e.altKey) return;
    if (e.isComposing || e.keyCode === 229) return; // IME candidate commit
    if (busy) {
      var a = activeAdapter();
      var ed = a && siteEnabled(a) ? a.findEditor() : null;
      if (ed && eventInsideEditor(e, ed)) swallow(e);
      return;
    }
    var claim = claimSend(e, true);
    if (claim) takeOver(e, claim);
  }

  function handleClick(e) {
    if (submitting || !state || !state.enabled) return;
    var clicked = e.target && e.target.closest ? e.target.closest('button, [role="button"]') : null;
    if (!clicked) return;
    var adapter = activeAdapter();
    if (!siteEnabled(adapter)) return;
    var sendBtn = adapter.findSendButton();
    if (!sendBtn) return;
    if (clicked !== sendBtn && !sendBtn.contains(clicked) && !clicked.contains(sendBtn)) return;
    if (busy) { swallow(e); return; }
    var claim = claimSend(e, false);
    if (claim) takeOver(e, claim);
  }

  // ---------- Preview panel ----------

  function closePreview() {
    if (previewEl && previewEl.parentNode) previewEl.parentNode.removeChild(previewEl);
    previewEl = null;
    pendingPreview = null;
    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus(); } catch (_) { /* gone */ }
    }
    lastFocus = null;
  }

  // Segments of the built prompt: "add" = what Caveman inserts, "same" =
  // the user's text, untouched.
  function diffSegments(built, userText) {
    var idx = userText ? built.indexOf(userText) : -1;
    if (idx < 0) return [{ type: "add", text: built }];
    var parts = [];
    if (idx > 0) parts.push({ type: "add", text: built.slice(0, idx) });
    parts.push({ type: "same", text: userText });
    var tail = idx + userText.length;
    if (tail < built.length) parts.push({ type: "add", text: built.slice(tail) });
    return parts;
  }

  function renderDiff(container, segments) {
    container.textContent = "";
    segments.forEach(function (seg) {
      var span = document.createElement(seg.type === "add" ? "ins" : "span");
      span.className = seg.type === "add" ? "caveman-web-diff-add" : "caveman-web-diff-same";
      span.textContent = seg.text;
      container.appendChild(span);
    });
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }

  function showPreview(adapter, editor, text) {
    closePreview();
    lastFocus = document.activeElement;
    pendingPreview = { adapter: adapter, editor: editor, original: text };
    var built = buildPrompt(adapter, text);
    var rec = ns.state.computeRecord(text, currentInstruction(adapter), state.mode, adapter.key);

    previewEl = el("div", {
      id: "caveman-web-preview",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": "Caveman Web preview"
    });

    var head = el("div", { "class": "caveman-web-preview-head" });
    head.appendChild(el("strong", null, "Caveman draft"));
    head.appendChild(el("span", { "class": "caveman-web-preview-mode" }, String(state.mode).charAt(0).toUpperCase() + String(state.mode).slice(1)));
    head.appendChild(el("span", { "class": "caveman-web-preview-est" },
      "+" + rec.instructionTokens + " tok added · est. " +
      ns.state.formatCompact(rec.estSavedOutputTokens) + " saved on reply"));
    var closeBtn = el("button", { type: "button", "aria-label": "Close", "class": "caveman-web-x" }, "×");
    head.appendChild(closeBtn);
    previewEl.appendChild(head);

    previewEl.appendChild(el("div", { "class": "caveman-web-preview-label" }, "Diff · highlighted = added by Caveman"));
    var diff = el("div", { "class": "caveman-web-preview-diff" });
    renderDiff(diff, diffSegments(built, text));
    previewEl.appendChild(diff);

    var details = el("details", { "class": "caveman-web-preview-advanced" });
    details.appendChild(el("summary", null, "Edit before send"));
    var textarea = el("textarea", { spellcheck: "false", "aria-label": "Enhanced prompt" });
    textarea.value = built;
    textarea.addEventListener("input", function () {
      renderDiff(diff, diffSegments(textarea.value, text));
    });
    details.appendChild(textarea);
    previewEl.appendChild(details);

    var actions = el("div", { "class": "caveman-web-preview-actions" });
    actions.appendChild(el("span", { "class": "caveman-web-preview-hint" }, "Esc cancel · Ctrl+Enter send"));
    var cancelBtn = el("button", { type: "button" }, "Cancel");
    var origBtn = el("button", { type: "button" }, "Send original");
    var sendBtn = el("button", { type: "button", "class": "primary" }, "Send enhanced");
    actions.appendChild(cancelBtn);
    actions.appendChild(origBtn);
    actions.appendChild(sendBtn);
    previewEl.appendChild(actions);

    function sendWith(value, record) {
      if (!pendingPreview) return;
      var p = pendingPreview;
      closePreview();
      busy = true;
      (async function () {
        try {
          if (value === text) {
            await submitWhenReady(p.adapter, p.editor);
          } else {
            await injectAndSend(p.adapter, p.editor, text, value, { record: record });
          }
        } finally {
          busy = false;
        }
      })();
    }

    closeBtn.addEventListener("click", closePreview);
    cancelBtn.addEventListener("click", closePreview);
    sendBtn.addEventListener("click", function () { sendWith(textarea.value, true); });
    origBtn.addEventListener("click", function () { sendWith(text, false); });

    previewEl.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        closePreview();
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        sendWith(textarea.value, true);
      } else if (e.key === "Tab") {
        // Keep focus inside the dialog.
        var focusables = Array.prototype.filter.call(
          previewEl.querySelectorAll("button, summary, textarea"),
          function (n) { return n.offsetParent !== null; }
        );
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }, true);

    document.documentElement.appendChild(previewEl);
    sendBtn.focus();
  }

  // ---------- Toast ----------

  function showToast(message) {
    if (!toastEl || !document.documentElement.contains(toastEl)) {
      toastEl = el("div", { id: "caveman-web-toast", role: "status", "aria-live": "polite" });
      document.documentElement.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add("visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (toastEl) toastEl.classList.remove("visible");
    }, 1600);
  }

  // ---------- Boot ----------

  function onStorageChanged(changes) {
    if (!state) return;
    var patch = {};
    Object.keys(changes).forEach(function (k) { patch[k] = changes[k].newValue; });
    state = ns.state.withDefaults(Object.assign({}, state, patch));
    updateBadge();
  }

  (async function boot() {
    try {
      await loadState();
      dlog("init", {
        adapter: ns.adapters.getActiveSite(),
        enabled: state.enabled,
        mode: state.mode,
        host: location.hostname
      });
      document.addEventListener("keydown", handleKeyDown, true);
      document.addEventListener("click", handleClick, true);
      ns.badge.onActivate(function (enabled) {
        if (enabled) cycleMode();
        else toggleEnabled();
      });
      ns.storage.onChanged(onStorageChanged);
      updateBadge();
      ns.adapters.createDomWatcher(updateBadge);
    } catch (err) {
      dwarn("init failed", err);
    }
  })();

  // Exposed for tests and debugging.
  ns.content = { diffSegments: diffSegments };
})();
