// Promise wrapper around browser.storage.local.
// Every call resolves (never rejects) so an orphaned content script, after
// the extension is reloaded, degrades quietly instead of throwing.
(function () {
  function api() {
    return typeof globalThis.browser !== "undefined" && globalThis.browser.storage
      ? globalThis.browser
      : globalThis.chrome;
  }

  function get(keys) {
    return new Promise(function (resolve) {
      try {
        api().storage.local.get(keys, function (items) {
          resolve(items || {});
        });
      } catch (_) {
        resolve({});
      }
    });
  }

  function set(obj) {
    return new Promise(function (resolve) {
      try {
        api().storage.local.set(obj, function () { resolve(); });
      } catch (_) {
        resolve();
      }
    });
  }

  function getAll() {
    return get(null);
  }

  function onChanged(cb) {
    try {
      api().storage.onChanged.addListener(function (changes, area) {
        if (area === "local") cb(changes);
      });
    } catch (_) { /* context gone */ }
  }

  globalThis.CavemanWeb = globalThis.CavemanWeb || {};
  globalThis.CavemanWeb.storage = {
    get: get,
    set: set,
    getAll: getAll,
    onChanged: onChanged
  };
})();
