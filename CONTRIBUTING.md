# Contributing to Caveman Web

Thanks for helping. The most valuable contribution is usually the smallest:
**a site changed its page and the selectors need patching.** That guide is in
[docs/ADDING_A_SITE.md](docs/ADDING_A_SITE.md).

## Ground rules

These are product decisions, not style preferences. PRs that break them
won't be merged:

1. **No network requests.** The extension never calls a server.
2. **No chat storage.** Prompt text is read at send time and dropped. Only
   numeric counters are persisted.
3. **No new permissions** unless there's no other way, discussed in an issue
   first. Today the only API permission is `storage`.
4. **No build step for the extension itself.** Plain scripts that load in
   the browser as written. `npm run build` only zips files.
5. **Honest copy.** Token numbers are estimates and the UI says so.

## Setup

```sh
git clone https://github.com/bakill3/cavemen-web
cd cavemen-web
npm install
npx playwright install chromium   # once, for e2e
```

Load it: `chrome://extensions` → Developer mode → **Load unpacked** → pick
the repo folder. After editing, press the reload icon on the extension card
and refresh the chat tab.

## Commands

| Command | What it does |
|---|---|
| `npm run check` | ESLint (zero warnings) + unit tests |
| `npm test` | Unit tests, Node's built-in runner, no deps |
| `npm run test:e2e` | Loads the real extension in Chromium against local mock chat pages |
| `npm run build` | Writes Chrome and Firefox zips to `dist/` |
| `npm run screenshots` | Regenerates `docs/images/*.png` from the real UI |
| `node scripts/make-readme-art.js` | Regenerates the animated `docs/*.svg` |

## How the code is laid out

```
src/
  shared/          plain scripts loaded everywhere, no I/O except storage.js
    sites.js         site registry: the single source of truth
    defaults.js      default settings (site maps generated from sites.js)
    prompt-builder.js  mode instructions, marker detection
    token-estimator.js local token heuristic
    state.js         pure helpers: merge, stats records, history, import/export
    storage.js       promise wrapper around storage.local
  content/         runs on chat sites
    site-adapters.js declarative per-site selectors + viewport fallback
    dom-utils.js     writes text so React/ProseMirror/Lexical notice
    content-script.js Enter/click interception, preview dialog, hotkeys
    badge.js         on-page badge
  background/
    service-worker.js settings migration, serialized stats writes, toolbar badge
  popup/           toolbar popup (dashboard + settings, 4 languages)
  welcome/         first-run page
```

The flow on send:

```mermaid
sequenceDiagram
    participant U as You
    participant CS as content-script.js
    participant A as site adapter
    participant SW as service worker
    participant S as Chat site
    U->>CS: Enter / click send
    CS->>A: findEditor(), getEditorText()
    alt already has a [Caveman …] marker
        CS-->>S: let the event through untouched
    else
        CS->>CS: preventDefault, build prompt
        CS->>A: setEditorText(prompt)
        CS->>SW: caveman:record {numbers only}
        CS->>A: wait for enabled send button, click
        A->>S: site sends the combined text
    end
```

## Tests

- **Unit** (`tests/unit/`): load `src/shared/*` into a VM and test them
  directly. `manifest.test.js` fails if `manifest.json`, the site registry
  and the adapters drift apart, or if a referenced file doesn't exist.
- **E2E** (`tests/e2e/`): Playwright launches Chromium with the unpacked
  extension and routes `https://chatgpt.com/` and friends to local fixtures,
  so manifest matching, the service worker and the content scripts run for
  real with no network.

If you change behavior, add or update a test. If you fix a bug, add the test
that would have caught it.

## Changelog and releases

Every change adds a line under **[Unreleased]** in `CHANGELOG.md`.

To release: bump `version` in both `manifest.json` and `package.json` (a test
enforces they match), move Unreleased to a new version heading, then push a
`vX.Y.Z` tag. The Release workflow builds the zips and attaches them to a
GitHub Release with the changelog section as notes.
