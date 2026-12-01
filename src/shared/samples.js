// Illustrative replies used by the popup and welcome page to show what each
// mode asks for. Hand-written examples, not recorded model output.
(function () {
  var SAMPLES = {
    question: "Why does my React component keep re-rendering?",
    normal:
      "Great question! Your component is re-rendering because you're creating a new " +
      "object reference on every render. Since React compares props by reference, it " +
      "sees the object as changed and renders again. To fix this, you can wrap the " +
      "object in useMemo so the reference stays stable between renders. Let me know " +
      "if you'd like a code example!",
    lite:
      "Your component re-renders because a new object reference is created on every " +
      "render. React compares props by reference, so it sees a change. Wrap the object " +
      "in useMemo to keep the reference stable.",
    full:
      "New object ref each render. React compares by reference, sees change, " +
      "re-renders. Fix: wrap it in useMemo.",
    ultra:
      "• New obj ref per render\n• Ref compare → re-render\n• Fix: useMemo",
    wenyan:
      "Each render, new ref. React compares ref, deems changed, renders anew. " +
      "useMemo holds ref."
  };

  globalThis.CavemanWeb = globalThis.CavemanWeb || {};
  globalThis.CavemanWeb.samples = SAMPLES;
})();
