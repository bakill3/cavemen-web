// Prompt builder and marker checks.
(function () {
  var PROMPTS = {
    lite:
      "Reply concise. Remove filler and pleasantries. Keep grammar natural. " +
      "Keep technical details, code, commands, paths, URLs, names, numbers, and errors exact.",
    full:
      "CAVEMAN MODE. Terse direct prose. No filler. No pleasantries. No hedging. " +
      "Fragments OK. Keep full technical accuracy. Preserve code, commands, paths, URLs, " +
      "names, numbers, errors, and technical terms exactly. Prefer compact bullets. " +
      "Say only what matters.",
    ultra:
      "CAVEMAN ULTRA. Maximum compression. Telegraphic style. No intro. No outro. " +
      "No repetition. Drop articles where safe. Keep all technical facts. Preserve code, " +
      "commands, paths, URLs, names, numbers, errors, and API names exactly. " +
      "Compact bullets. Important warnings stay.",
    wenyan:
      "Wenyan compression mode. Answer in the SAME LANGUAGE as the user's input. " +
      "Do NOT switch to Chinese or any other language. Apply only the classical-terse " +
      "structural style: maximum compression, drop articles and connectors, omit subjects " +
      "when implied, verbs before objects, no filler, no hedging, no pleasantries. " +
      "Preserve code, commands, paths, URLs, names, numbers, errors, and technical terms " +
      "exactly. Technical accuracy first."
  };

  var MARKER_RE = new RegExp(
    [
      "\\[Caveman (?:lite|full|ultra|wenyan)\\]",
      "CAVEMAN MODE\\.",
      "CAVEMAN ULTRA\\.",
      "Reply concise\\. Remove filler and pleasantries",
      "Wenyan compression mode\\.",
      "文言文 mode\\." // legacy opener, kept so old pasted prompts still self-detect
    ].join("|"),
    "i"
  );

  var MAX_INPUT_CHARS = 50000;

  function cleanCustomPrompt(text) {
    return String(text || "").trim();
  }

  function getInstruction(mode, customPrompt) {
    var custom = cleanCustomPrompt(customPrompt);
    return custom || PROMPTS[mode] || PROMPTS.full;
  }

  function build(mode, userText, opts) {
    opts = opts || {};
    var instr = getInstruction(mode, opts.customPrompt);
    var safe = userText == null ? "" : String(userText);
    if (safe.length > MAX_INPUT_CHARS) safe = safe.slice(0, MAX_INPUT_CHARS);
    var marker = "[Caveman " + (mode || "full") + "]";
    if (opts.placement === "append") {
      return safe + "\n\n---\n" + marker + " " + instr;
    }
    return marker + " " + instr + "\n\n---\n" + safe;
  }

  // Marker lives at the start (prepend) or end (append) of the prompt.
  // Scan both ends so pasting a long body that already contains the marker
  // beyond a fixed cap still gets detected.
  var SCAN_WINDOW = 4000;
  function hasMarker(text) {
    if (!text) return false;
    var s = String(text);
    if (s.length <= SCAN_WINDOW * 2) return MARKER_RE.test(s);
    var head = s.slice(0, SCAN_WINDOW);
    var tail = s.slice(-SCAN_WINDOW);
    return MARKER_RE.test(head) || MARKER_RE.test(tail);
  }

  globalThis.CavemanWeb = globalThis.CavemanWeb || {};
  globalThis.CavemanWeb.prompt = {
    PROMPTS: PROMPTS,
    build: build,
    getInstruction: getInstruction,
    cleanCustomPrompt: cleanCustomPrompt,
    hasMarker: hasMarker,
    MAX_INPUT_CHARS: MAX_INPUT_CHARS
  };
})();
