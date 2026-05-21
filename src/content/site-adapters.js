// Per-site editor and send-button adapters.
(function () {
  var dom = globalThis.CavemanWeb.dom;

  function isContentEditable(el) {
    if (!el) return false;
    var ce = el.getAttribute && el.getAttribute("contenteditable");
    return ce === "" || ce === "true" || ce === "plaintext-only";
  }

  function isFormField(el) {
    if (!el) return false;
    return el.tagName === "TEXTAREA" || el.tagName === "INPUT";
  }

  function isProbablyPromptEditor(el) {
    if (!el) return false;
    if (!dom.isVisible(el)) return false;
    if (el.disabled) return false;
    if (el.readOnly) return false;
    if (el.getAttribute && el.getAttribute("aria-disabled") === "true") return false;
    if (isFormField(el)) {
      if (el.type && /^(button|submit|reset|hidden|file|image|checkbox|radio)$/i.test(el.type)) return false;
      return true;
    }
    if (isContentEditable(el)) return true;
    var role = el.getAttribute && el.getAttribute("role");
    return role === "textbox" || role === "combobox";
  }

  function setEditorText(el, text) {
    if (!el) return;
    if (isFormField(el)) {
      dom.setTextareaValue(el, text);
    } else {
      dom.setContentEditableText(el, text);
    }
  }

  function getEditorText(el) {
    if (!el) return "";
    if (isFormField(el)) return el.value || "";
    return dom.getContentEditableText(el);
  }

  function clickIfEnabled(btn) {
    if (!btn) return false;
    if (btn.disabled) return false;
    if (btn.getAttribute && btn.getAttribute("aria-disabled") === "true") return false;
    btn.click();
    return true;
  }

  function scopedSendButton(editor, selectors) {
    if (!editor) return null;
    var scope = editor.closest("form") ||
                editor.closest('[role="form"]') ||
                editor.closest("footer") ||
                editor.parentElement;
    for (var i = 0; i < selectors.length && scope; i++) {
      var node = scope.querySelector(selectors[i]);
      if (node) return node;
      var up1 = scope.parentElement;
      if (up1) {
        node = up1.querySelector(selectors[i]);
        if (node) return node;
      }
    }
    return document.querySelector(selectors[0]) || null;
  }

  function genericEditor() {
    var selectors = [
      'textarea',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      '[role="textbox"]'
    ];
    var fallback = null;
    for (var i = 0; i < selectors.length; i++) {
      var nodes = document.querySelectorAll(selectors[i]);
      for (var j = 0; j < nodes.length; j++) {
        var n = nodes[j];
        if (!isProbablyPromptEditor(n)) continue;
        if (document.activeElement === n) return n;
        if (!fallback) fallback = n;
      }
    }
    return fallback;
  }

  // Heuristic when adapter selectors break (site redesign): pick the largest
  // visible editor anchored near the bottom of the viewport.
  function viewportEditorFallback() {
    var nodes = document.querySelectorAll(
      'textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"]'
    );
    var best = null;
    var bestScore = -Infinity;
    var vh = window.innerHeight || 800;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (!isProbablyPromptEditor(n)) continue;
      var r = n.getBoundingClientRect();
      if (r.width < 120 || r.height < 18) continue;
      if (r.bottom < 0 || r.top > vh) continue;
      var area = r.width * r.height;
      var distFromBottom = Math.abs(vh - r.bottom);
      var score = area - distFromBottom * 3;
      if (document.activeElement === n) score += 1e6;
      if (score > bestScore) { bestScore = score; best = n; }
    }
    return best;
  }

  // Wrap an adapter's findEditor so a null result falls back to the viewport
  // heuristic. Adapter selectors stay authoritative; heuristic only fires
  // when the site DOM changed underneath us.
  function withHeuristic(adapter) {
    var original = adapter.findEditor;
    adapter.findEditor = function () {
      var found = null;
      try { found = original.call(adapter); } catch (_) { found = null; }
      if (found && isProbablyPromptEditor(found)) return found;
      return viewportEditorFallback();
    };
    return adapter;
  }

  function genericSend(editor) {
    return scopedSendButton(editor, [
      'button[aria-label*="Send" i]',
      'button[data-testid*="send" i]',
      'button[type="submit"]',
      '[role="button"][aria-label*="Send" i]'
    ]);
  }

  // -------- ChatGPT --------
  var chatgpt = {
    key: "chatgpt",
    matches: function () {
      return /(^|\.)chatgpt\.com$/.test(location.hostname) ||
             /(^|\.)chat\.openai\.com$/.test(location.hostname);
    },
    findEditor: function () {
      return (
        document.querySelector('#prompt-textarea') ||
        document.querySelector('div[contenteditable="true"][role="textbox"]') ||
        document.querySelector('textarea[data-id]') ||
        document.querySelector('main textarea')
      );
    },
    findSendButton: function () {
      var editor = this.findEditor();
      return scopedSendButton(editor, [
        '[data-testid="send-button"]',
        '[data-testid="fruitjuice-send-button"]',
        'button[aria-label*="Send" i]'
      ]);
    },
    setEditorText: setEditorText,
    getEditorText: getEditorText,
    submit: clickIfEnabled
  };

  // -------- Claude --------
  var claude = {
    key: "claude",
    matches: function () {
      return /(^|\.)claude\.ai$/.test(location.hostname);
    },
    findEditor: function () {
      return (
        document.querySelector('div[contenteditable="true"][role="textbox"]') ||
        document.querySelector('div.ProseMirror[contenteditable="true"]') ||
        document.querySelector('[contenteditable="true"]')
      );
    },
    findSendButton: function () {
      var editor = this.findEditor();
      return scopedSendButton(editor, [
        'button[aria-label*="Send" i]',
        'button[aria-label*="message" i]',
        'button[type="submit"]'
      ]);
    },
    setEditorText: setEditorText,
    getEditorText: getEditorText,
    submit: clickIfEnabled
  };

  // -------- Gemini --------
  var gemini = {
    key: "gemini",
    matches: function () {
      return /(^|\.)gemini\.google\.com$/.test(location.hostname);
    },
    findEditor: function () {
      return (
        document.querySelector('rich-textarea div[contenteditable="true"]') ||
        document.querySelector('div.ql-editor[contenteditable="true"]') ||
        document.querySelector('div[contenteditable="true"][role="textbox"]')
      );
    },
    findSendButton: function () {
      var editor = this.findEditor();
      return scopedSendButton(editor, [
        'button[aria-label*="Send message" i]',
        'button[aria-label*="Send" i]',
        'button.send-button'
      ]);
    },
    setEditorText: setEditorText,
    getEditorText: getEditorText,
    submit: clickIfEnabled
  };

  var deepseek = {
    key: "deepseek",
    matches: function () {
      return /(^|\.)chat\.deepseek\.com$/.test(location.hostname);
    },
    findEditor: function () {
      return (
        document.querySelector('textarea#chat-input') ||
        document.querySelector('textarea[placeholder]') ||
        document.querySelector('textarea')
      );
    },
    findSendButton: function () {
      var editor = this.findEditor();
      if (!editor) return null;
      // Walk up to the input row container.
      var row = editor.closest('[class*="chat"]') ||
                editor.closest('form') ||
                editor.parentElement && editor.parentElement.parentElement;
      var candidates = [
        'button[aria-label*="Send" i]',
        'button[type="submit"]',
        'div[role="button"][aria-disabled="false"]',
        'div[role="button"]'
      ];
      for (var i = 0; i < candidates.length; i++) {
        var btn = row && row.querySelector(candidates[i]);
        if (btn) return btn;
      }
      return null;
    },
    setEditorText: setEditorText,
    getEditorText: getEditorText,
    submit: clickIfEnabled
  };

  var mistral = {
    key: "mistral",
    matches: function () {
      return /(^|\.)chat\.mistral\.ai$/.test(location.hostname) ||
             /(^|\.)lechat\.mistral\.ai$/.test(location.hostname);
    },
    findEditor: genericEditor,
    findSendButton: function () {
      return genericSend(this.findEditor());
    },
    setEditorText: setEditorText,
    getEditorText: getEditorText,
    submit: clickIfEnabled
  };

  var qwen = {
    key: "qwen",
    matches: function () {
      return /(^|\.)chat\.qwen\.ai$/.test(location.hostname);
    },
    findEditor: genericEditor,
    findSendButton: function () {
      return genericSend(this.findEditor());
    },
    setEditorText: setEditorText,
    getEditorText: getEditorText,
    submit: clickIfEnabled
  };

  var perplexity = {
    key: "perplexity",
    matches: function () {
      return /(^|\.)perplexity\.ai$/.test(location.hostname);
    },
    findEditor: genericEditor,
    findSendButton: function () {
      return genericSend(this.findEditor());
    },
    setEditorText: setEditorText,
    getEditorText: getEditorText,
    submit: clickIfEnabled
  };

  var poe = {
    key: "poe",
    matches: function () {
      return /(^|\.)poe\.com$/.test(location.hostname);
    },
    findEditor: genericEditor,
    findSendButton: function () {
      return genericSend(this.findEditor());
    },
    setEditorText: setEditorText,
    getEditorText: getEditorText,
    submit: clickIfEnabled
  };

  var fallback = {
    key: "generic",
    matches: function () { return true; },
    findEditor: function () {
      return (
        document.querySelector('textarea') ||
        document.querySelector('[contenteditable="true"]') ||
        document.querySelector('[role="textbox"]')
      );
    },
    findSendButton: function () {
      return (
        document.querySelector('button[type="submit"]') ||
        document.querySelector('button[aria-label*="Send" i]')
      );
    },
    setEditorText: setEditorText,
    getEditorText: getEditorText,
    submit: clickIfEnabled
  };

  // Install heuristic fallback on every site-specific adapter. The generic
  // fallback already searches broadly so we leave it alone.
  [chatgpt, claude, gemini, deepseek, mistral, qwen, perplexity, poe].forEach(withHeuristic);

  function pickAdapter() {
    var ordered = [chatgpt, claude, gemini, deepseek, mistral, qwen, perplexity, poe];
    for (var i = 0; i < ordered.length; i++) {
      if (ordered[i].matches()) return ordered[i];
    }
    return fallback;
  }

  // Watches the DOM for SPA route changes / late editor mounts and fires a
  // throttled callback. Used by the content script to keep the badge in sync.
  function createDomWatcher(onChange) {
    var pending = false;
    function fire() {
      if (pending) return;
      pending = true;
      var raf = (typeof requestAnimationFrame === "function")
        ? requestAnimationFrame
        : function (cb) { return setTimeout(cb, 16); };
      raf(function () {
        pending = false;
        try { onChange(); } catch (_) { /* ignore */ }
      });
    }
    var mo = new MutationObserver(fire);
    try {
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (_) { /* opaque doc */ }
    return mo;
  }

  function getActiveSite() {
    var a = pickAdapter();
    return (a && a.key) || null;
  }

  globalThis.CavemanWeb = globalThis.CavemanWeb || {};
  globalThis.CavemanWeb.adapters = {
    chatgpt: chatgpt,
    claude: claude,
    gemini: gemini,
    deepseek: deepseek,
    mistral: mistral,
    qwen: qwen,
    perplexity: perplexity,
    poe: poe,
    fallback: fallback,
    pickAdapter: pickAdapter,
    getActiveSite: getActiveSite,
    isProbablyPromptEditor: isProbablyPromptEditor,
    viewportEditorFallback: viewportEditorFallback,
    createDomWatcher: createDomWatcher
  };
})();
