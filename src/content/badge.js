// Floating on-page badge.
//
// Click: cycles mode (or turns Caveman back on when it is off).
// show() is called from a MutationObserver, so it must be idempotent: it only
// touches the DOM when something actually changed. Otherwise every badge
// update would trigger another mutation and loop once per frame.
(function () {
  var el = null;
  // Set by the content script. A direct callback instead of window events,
  // which the host page could forge.
  var onActivate = null;
  var labelEl = null;
  var rendered = { mode: null, enabled: null, visible: false };

  var MODE_LABEL = { lite: "Lite", full: "Full", ultra: "Ultra", wenyan: "文言" };

  function ensure() {
    if (el && document.documentElement.contains(el)) return el;
    el = document.createElement("div");
    el.id = "caveman-web-badge";
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");

    var dot = document.createElement("span");
    dot.className = "caveman-web-badge-dot";
    dot.setAttribute("aria-hidden", "true");
    el.appendChild(dot);

    labelEl = document.createElement("span");
    labelEl.className = "caveman-web-badge-label";
    el.appendChild(labelEl);

    function activate(e) {
      e.preventDefault();
      e.stopPropagation();
      if (onActivate) onActivate(rendered.enabled);
    }
    el.addEventListener("click", activate);
    el.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") activate(e);
    });
    document.documentElement.appendChild(el);
    rendered = { mode: null, enabled: null, visible: false };
    return el;
  }

  function show(mode, enabled) {
    var n = ensure();
    var on = enabled !== false;
    if (rendered.visible && rendered.mode === mode && rendered.enabled === on) return;
    labelEl.textContent = on ? (MODE_LABEL[mode] || "Full") : "Off";
    n.classList.toggle("is-off", !on);
    n.setAttribute("data-mode", mode || "full");
    n.title = on
      ? "Caveman Web · " + (MODE_LABEL[mode] || "Full") + " mode. Click to cycle."
      : "Caveman Web is off. Click to turn on.";
    n.setAttribute("aria-label", n.title);
    if (!rendered.visible) n.style.display = "flex";
    rendered = { mode: mode, enabled: on, visible: true };
  }

  function hide() {
    if (el && rendered.visible) {
      el.style.display = "none";
      rendered.visible = false;
    }
  }

  // Small rising chip above the badge after a send, e.g. "−120 tok".
  function flash(text) {
    if (!el || !rendered.visible) return;
    var chip = document.createElement("div");
    chip.className = "caveman-web-flash";
    chip.setAttribute("aria-hidden", "true");
    chip.textContent = text;
    document.documentElement.appendChild(chip);
    el.classList.remove("pulse");
    // Force reflow so the animation restarts on rapid sends.
    void el.offsetWidth;
    el.classList.add("pulse");
    setTimeout(function () {
      if (chip.parentNode) chip.parentNode.removeChild(chip);
    }, 1400);
  }

  globalThis.CavemanWeb = globalThis.CavemanWeb || {};
  globalThis.CavemanWeb.badge = {
    show: show,
    hide: hide,
    flash: flash,
    onActivate: function (fn) { onActivate = fn; }
  };
})();
