// Per-site editor and send-button adapters.
//
// Adapters are declarative: a list of editor selectors and send-button
// selectors, tried in order. Selectors stay authoritative; when every one of
// them misses (site redesign), a viewport heuristic picks the most likely
// prompt editor so injection keeps working until the selectors are patched.
//
// To add a site: register it in src/shared/sites.js, add a defineAdapter()
// call below, add host patterns to manifest.json. See docs/ADDING_A_SITE.md.
(function () {
  var ns = globalThis.CavemanWeb;
  var dom = ns.dom;

  // ---------- Element predicates ----------

  function isContentEditable(el) {
    if (!el || !el.getAttribute) return false;
    var ce = el.getAttribute("contenteditable");
    return ce === "" || ce === "true" || ce === "plaintext-only";
  }

  function isFormField(el) {
    return !!el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT");
  }

  function isProbablyPromptEditor(el) {
    if (!el) return false;
    if (!dom.isVisible(el)) return false;
    if (el.disabled || el.readOnly) return false;
    if (el.getAttribute && el.getAttribute("aria-disabled") === "true") return false;
    if (isFormField(el)) {
      if (el.tagName === "INPUT" && el.type && !/^(text|search)$/i.test(el.type)) return false;
      return true;
    }
    if (isContentEditable(el)) return true;
    var role = el.getAttribute && el.getAttribute("role");
    return role === "textbox" || role === "combobox";
  }

  function isEnabledButton(btn) {
    if (!btn) return false;
    if (btn.disabled) return false;
    if (btn.getAttribute && btn.getAttribute("aria-disabled") === "true") return false;
    return true;
  }

  // ---------- Text I/O ----------

  function setEditorText(el, text) {
    if (!el) return;
    if (isFormField(el)) dom.setTextareaValue(el, text);
    else dom.setContentEditableText(el, text);
  }

  function getEditorText(el) {
    if (!el) return "";
    if (isFormField(el)) return el.value || "";
    return dom.getContentEditableText(el);
  }

  function clickIfEnabled(btn) {
    if (!isEnabledButton(btn)) return false;
    btn.click();
    return true;
  }

  // ---------- Lookup helpers ----------

  function firstMatch(selectors, root) {
    var scope = root || document;
    for (var i = 0; i < selectors.length; i++) {
      var nodes = scope.querySelectorAll(selectors[i]);
      for (var j = 0; j < nodes.length; j++) {
        if (dom.isVisible(nodes[j])) return nodes[j];
      }
    }
    return null;
  }

  // Search outward from the editor: form, then a few ancestor levels, then
  // the page. Keeps us from clicking an unrelated "Send" elsewhere.
  function scopedSendButton(editor, selectors) {
    if (!editor) return firstMatch(selectors);
    var scopes = [];
    var form = editor.closest("form") || editor.closest('[role="form"]');
    if (form) scopes.push(form);
    var node = editor.parentElement;
    for (var depth = 0; node && depth < 6; depth++) {
      scopes.push(node);
      node = node.parentElement;
    }
    for (var s = 0; s < scopes.length; s++) {
      var hit = firstMatch(selectors, scopes[s]);
      if (hit) return hit;
    }
    return firstMatch(selectors);
  }

  var GENERIC_EDITORS = [
    'div[contenteditable="true"][role="textbox"]',
    'textarea',
    'div[contenteditable="true"]',
    '[role="textbox"]'
  ];

  var GENERIC_SEND = [
    'button[aria-label*="Send" i]',
    'button[data-testid*="send" i]',
    'button[type="submit"]',
    '[role="button"][aria-label*="Send" i]'
  ];

  function genericEditor() {
    var fallback = null;
    for (var i = 0; i < GENERIC_EDITORS.length; i++) {
      var nodes = document.querySelectorAll(GENERIC_EDITORS[i]);
      for (var j = 0; j < nodes.length; j++) {
        var n = nodes[j];
        if (!isProbablyPromptEditor(n)) continue;
        if (document.activeElement === n || n.contains(document.activeElement)) return n;
        if (!fallback) fallback = n;
      }
    }
    return fallback;
  }

  // Safety net for site redesigns: the largest visible editor anchored near
  // the bottom of the viewport, with a big bonus for the focused one.
  function viewportEditorFallback() {
    var nodes = document.querySelectorAll(
      'textarea, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], [role="textbox"]'
    );
    var best = null;
    var bestScore = -Infinity;
    var vh = window.innerHeight || 800;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (!isProbablyPromptEditor(n)) continue;
      // Skip editors nested inside another candidate (ProseMirror wrappers).
      if (n.parentElement && n.parentElement.closest('[contenteditable="true"]')) continue;
      var r = n.getBoundingClientRect();
      if (r.width < 120 || r.height < 18) continue;
      if (r.bottom < 0 || r.top > vh) continue;
      var score = r.width * r.height - Math.abs(vh - r.bottom) * 3;
      if (document.activeElement === n || n.contains(document.activeElement)) score += 1e6;
      if (score > bestScore) { bestScore = score; best = n; }
    }
    return best;
  }

  // ---------- Adapter factory ----------

  // spec.editor: array of selectors, or a function returning an element.
  // spec.send:   array of selectors (scoped to the editor), or function(editor).
  function defineAdapter(spec) {
    var site = ns.sites.byKey(spec.key);
    var adapter = {
      key: spec.key,
      name: site ? site.name : spec.key,
      site: site,
      matches: function () {
        var s = ns.sites.forHost(location.hostname);
        return !!s && s.key === spec.key;
      },
      findEditor: function () {
        var found = null;
        try {
          found = typeof spec.editor === "function" ? spec.editor() : firstMatch(spec.editor);
        } catch (_) { found = null; }
        if (found && isProbablyPromptEditor(found)) return found;
        return viewportEditorFallback();
      },
      findSendButton: function (editor) {
        var ed = editor || this.findEditor();
        try {
          if (typeof spec.send === "function") return spec.send(ed);
          return scopedSendButton(ed, spec.send);
        } catch (_) {
          return null;
        }
      },
      setEditorText: setEditorText,
      getEditorText: getEditorText,
      submit: clickIfEnabled
    };
    return adapter;
  }

  // ---------- Site adapters ----------

  var registry = [
    defineAdapter({
      key: "chatgpt",
      editor: [
        '#prompt-textarea',
        'div[contenteditable="true"][role="textbox"]',
        'textarea[data-id]',
        'main textarea'
      ],
      send: [
        '[data-testid="send-button"]',
        '[data-testid="fruitjuice-send-button"]',
        'button[aria-label*="Send" i]'
      ]
    }),

    defineAdapter({
      key: "claude",
      editor: [
        'div.ProseMirror[contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]',
        'fieldset [contenteditable="true"]'
      ],
      send: [
        'button[aria-label*="Send" i]',
        'button[aria-label*="message" i]',
        'button[type="submit"]'
      ]
    }),

    defineAdapter({
      key: "gemini",
      editor: [
        'rich-textarea div[contenteditable="true"]',
        'div.ql-editor[contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]'
      ],
      send: [
        'button[aria-label*="Send message" i]',
        'button.send-button',
        'button[aria-label*="Send" i]'
      ]
    }),

    defineAdapter({
      key: "deepseek",
      editor: ['textarea#chat-input', 'textarea[placeholder]', 'textarea'],
      // DeepSeek's send control is an unlabeled div[role=button] in the
      // input row, so stay strictly inside that row.
      send: function (editor) {
        if (!editor) return null;
        var row = editor.closest('[class*="chat"]') ||
                  editor.closest("form") ||
                  (editor.parentElement && editor.parentElement.parentElement);
        if (!row) return null;
        return firstMatch([
          'button[aria-label*="Send" i]',
          'button[type="submit"]',
          'div[role="button"][aria-disabled="false"]',
          'div[role="button"]'
        ], row);
      }
    }),

    defineAdapter({ key: "mistral", editor: genericEditor, send: GENERIC_SEND }),
    defineAdapter({ key: "qwen", editor: genericEditor, send: GENERIC_SEND }),
    defineAdapter({
      key: "perplexity",
      editor: genericEditor,
      send: ['button[aria-label="Submit" i]'].concat(GENERIC_SEND)
    }),
    defineAdapter({ key: "poe", editor: genericEditor, send: GENERIC_SEND })
  ];

  var byKey = {};
  registry.forEach(function (a) { byKey[a.key] = a; });

  function pickAdapter() {
    var site = ns.sites.forHost(location.hostname);
    return (site && byKey[site.key]) || null;
  }

  function getActiveSite() {
    var a = pickAdapter();
    return a ? a.key : null;
  }

  // Throttled (one per frame) MutationObserver for SPA route changes and
  // late-mounted editors.
  function createDomWatcher(onChange) {
    var pending = false;
    var raf = typeof requestAnimationFrame === "function"
      ? requestAnimationFrame
      : function (cb) { return setTimeout(cb, 16); };
    var mo = new MutationObserver(function () {
      if (pending) return;
      pending = true;
      raf(function () {
        pending = false;
        try { onChange(); } catch (_) { /* ignore */ }
      });
    });
    try {
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (_) { /* opaque doc */ }
    return mo;
  }

  ns.adapters = Object.assign({}, byKey, {
    registry: registry,
    defineAdapter: defineAdapter,
    pickAdapter: pickAdapter,
    getActiveSite: getActiveSite,
    isProbablyPromptEditor: isProbablyPromptEditor,
    isEnabledButton: isEnabledButton,
    viewportEditorFallback: viewportEditorFallback,
    scopedSendButton: scopedSendButton,
    createDomWatcher: createDomWatcher
  });
})();
