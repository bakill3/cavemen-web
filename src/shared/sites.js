// Single source of truth for supported sites.
//
// Everything that needs a site list (defaults, adapters, popup, welcome page,
// tests that check manifest.json) reads it from here. Adding a site means
// adding one entry below, one adapter in src/content/site-adapters.js, and the
// host patterns in manifest.json. `npm test` fails if those drift apart.
(function () {
  var SITES = [
    {
      key: "chatgpt",
      name: "ChatGPT",
      color: "#10a37f",
      hosts: ["chatgpt.com", "chat.openai.com"],
      url: "https://chatgpt.com/"
    },
    {
      key: "claude",
      name: "Claude",
      color: "#d97757",
      hosts: ["claude.ai"],
      url: "https://claude.ai/new"
    },
    {
      key: "gemini",
      name: "Gemini",
      color: "#4f8cf7",
      hosts: ["gemini.google.com"],
      url: "https://gemini.google.com/app"
    },
    {
      key: "deepseek",
      name: "DeepSeek",
      color: "#4d6bfe",
      hosts: ["chat.deepseek.com"],
      url: "https://chat.deepseek.com/"
    },
    {
      key: "mistral",
      name: "Mistral",
      color: "#fa520f",
      hosts: ["chat.mistral.ai", "lechat.mistral.ai"],
      url: "https://chat.mistral.ai/chat"
    },
    {
      key: "qwen",
      name: "Qwen",
      color: "#615ced",
      hosts: ["chat.qwen.ai"],
      url: "https://chat.qwen.ai/"
    },
    {
      key: "perplexity",
      name: "Perplexity",
      color: "#20b8cd",
      hosts: ["perplexity.ai", "www.perplexity.ai"],
      url: "https://www.perplexity.ai/"
    },
    {
      key: "poe",
      name: "Poe",
      color: "#b92b27",
      hosts: ["poe.com"],
      url: "https://poe.com/"
    }
  ];

  function byKey(key) {
    for (var i = 0; i < SITES.length; i++) {
      if (SITES[i].key === key) return SITES[i];
    }
    return null;
  }

  // Exact host or any subdomain of a listed host.
  function forHost(hostname) {
    var h = String(hostname || "").toLowerCase();
    for (var i = 0; i < SITES.length; i++) {
      var hosts = SITES[i].hosts;
      for (var j = 0; j < hosts.length; j++) {
        if (h === hosts[j] || h.slice(-(hosts[j].length + 1)) === "." + hosts[j]) {
          return SITES[i];
        }
      }
    }
    return null;
  }

  function keys() {
    return SITES.map(function (s) { return s.key; });
  }

  // "https://chatgpt.com/*" style patterns, as used in manifest.json.
  function matchPatterns() {
    var out = [];
    SITES.forEach(function (s) {
      s.hosts.forEach(function (h) { out.push("https://" + h + "/*"); });
    });
    return out;
  }

  globalThis.CavemanWeb = globalThis.CavemanWeb || {};
  globalThis.CavemanWeb.sites = {
    list: SITES,
    byKey: byKey,
    forHost: forHost,
    keys: keys,
    matchPatterns: matchPatterns
  };
})();
