// DOM helpers shared by all site adapters.
// We deliberately use native value setters + dispatched input events so
// React/Vue/Svelte controlled components see the change.
(function () {
  function dispatchInput(el) {
    el.dispatchEvent(
      new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertText" })
    );
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function setTextareaValue(el, value) {
    var proto = HTMLTextAreaElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) {
      desc.set.call(el, value);
    } else {
      el.value = value;
    }
    dispatchInput(el);
  }

  function selectAll(el) {
    var sel = document.getSelection();
    if (!sel) return null;
    sel.removeAllRanges();
    var range = document.createRange();
    range.selectNodeContents(el);
    sel.addRange(range);
    return sel;
  }

  // Future-proof path for when execCommand is removed. Drives a beforeinput
  // event so framework editors (ProseMirror, Slate, Lexical) can react.
  function insertViaSelection(el, value) {
    try {
      var sel = document.getSelection();
      if (!sel || sel.rangeCount === 0) return false;
      var beforeEvt = new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertReplacementText",
        data: value
      });
      var cancelled = !el.dispatchEvent(beforeEvt);
      if (cancelled) return true; // framework handled it
      var range = sel.getRangeAt(0);
      range.deleteContents();
      var node = document.createTextNode(value);
      range.insertNode(node);
      range.setStartAfter(node);
      range.setEndAfter(node);
      sel.removeAllRanges();
      sel.addRange(range);
      el.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        cancelable: true,
        inputType: "insertReplacementText",
        data: value
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function setContentEditableText(el, value) {
    el.focus();
    selectAll(el);
    // execCommand is deprecated but still the most reliable way to drive
    // ProseMirror / Slate / Quill editors used by ChatGPT, Claude, Gemini.
    // Selection/Range is the future-proof fallback for when browsers drop it.
    var ok = false;
    try {
      ok = document.execCommand("insertText", false, value);
    } catch (_) {
      ok = false;
    }
    if (ok) return;
    if (insertViaSelection(el, value)) return;
    // Last-resort fallback. Loses formatting but preserves text.
    el.textContent = value;
    dispatchInput(el);
  }

  function getContentEditableText(el) {
    return el.innerText || el.textContent || "";
  }

  function clearContentEditable(el) {
    selectAll(el);
    try {
      if (document.execCommand("delete", false)) return;
    } catch (_) { /* fall through */ }
    try {
      var sel = document.getSelection();
      if (sel && sel.rangeCount > 0) {
        sel.getRangeAt(0).deleteContents();
        return;
      }
    } catch (_) { /* fall through */ }
    el.textContent = "";
  }

  function isVisible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  globalThis.CavemanWeb = globalThis.CavemanWeb || {};
  globalThis.CavemanWeb.dom = {
    dispatchInput: dispatchInput,
    setTextareaValue: setTextareaValue,
    setContentEditableText: setContentEditableText,
    getContentEditableText: getContentEditableText,
    clearContentEditable: clearContentEditable,
    insertViaSelection: insertViaSelection,
    isVisible: isVisible
  };
})();
