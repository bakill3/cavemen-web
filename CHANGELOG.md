# Changelog

All notable changes to **Caveman Web** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Maintainer rule:** every code change MUST add an entry under
> **[Unreleased]** before the change is committed. Releases promote that
> section to a new version heading.

## [Unreleased]

### Added
- **New visual design across every surface.** Neutral near-black / off-white
  surfaces with hairline borders and a single amber accent, automatic light
  and dark themes, a cairn logo mark, segmented mode switcher, smooth area
  chart, and frosted-glass badge, toast and preview dialog on chat pages.
- **Savings dashboard in the popup.** Animated estimated-tokens-saved hero
  number, a 14-day bar chart, per-site prompt counts, a daily streak, and a
  Lifetime / Session switch. Backed by new integer-only `history` (last 30
  days, auto-pruned) and `siteStats` storage keys.
- **Redesigned popup.** Big power switch, mode cards with intensity meters, a
  live sample reply per mode with token estimates, site cards that mark the
  active tab's site, collapsible settings groups.
- **Welcome page** (`src/welcome/`), opened once on first install: animated
  demo, side-by-side mode comparison wired to the real setting, site links,
  privacy summary, shortcuts.
- **Toolbar icon badge** showing the current mode (L / F / U / 文) or OFF.
  Can be turned off in Settings → Display.
- **Settings export / import** as JSON. Imports are validated key by key;
  counters are never imported.
- Preview dialog: Esc cancels, Ctrl/Cmd+Enter sends, focus is trapped in the
  dialog and restored afterwards, and the header shows the instruction cost and
  estimated reply saving.
- Badge flashes the estimated saving after each send; clicking the badge
  while Caveman is off turns it back on.
- `src/shared/sites.js`: a single site registry feeding defaults, adapters,
  popup and welcome page.
- `src/shared/state.js`: pure, unit-tested helpers for settings merge, stats
  records, history, streaks, import/export.
- Declarative adapter API (`defineAdapter({ key, editor, send })`) and
  `docs/ADDING_A_SITE.md`.
- `npm run build`: zero-dependency packager writing Chrome and Firefox zips to
  `dist/`. The Firefox manifest uses `background.scripts`.
- Real end-to-end suite (22 tests): Playwright loads the unpacked extension and
  serves local fixtures at the real chat-site URLs.
- Unit suite on `node:test` (45 tests), including manifest/registry/adapter
  drift checks and i18n key coverage.
- GitHub Actions: CI (lint, unit on Node 20 and 22, e2e, package) and a tag-driven
  release workflow that attaches the zips to a GitHub Release.
- Community files: CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, issue forms
  (including a "site stopped working" form), PR template, Dependabot.
- Animated README art generated from the extension's own samples
  (`scripts/make-readme-art.js`) and real UI screenshots
  (`npm run screenshots`).

### Changed
- Stats are written by the service worker through a serialized queue instead
  of read-modify-write from each tab, so concurrent tabs no longer lose counts.
- After injecting, the content script waits up to 800 ms for the site's send
  button to become enabled instead of trying once.
- Send-button lookup searches outward from the editor (form, then up to six
  ancestor levels) and ignores invisible matches.
- Storage wrapper never throws, so a content script orphaned by an extension
  reload goes quiet instead of erroring on every key press.
- `npm run lint` now fails on warnings and also lints `tests/`.

### Fixed
- **Quick follow-up sends went out without the instruction.** A 250 ms
  post-send guard let the next Enter (or a re-send right after cancelling the
  preview) fall through to the site's own send. The guard now covers only the
  extension's own synthetic click, and Enter during an in-flight send is held
  instead of passed through.
- **Badge re-render loop.** `badge.show()` rewrote the DOM on every call and
  was called from a MutationObserver, so it re-rendered every animation frame
  forever on every chat tab. It now only touches the DOM when something changed.
- **Lint and e2e never ran.** `run-eslint.js` resolved a path blocked by
  ESLint's `exports` map and always reported "not installed";
  `playwright.config.js` had a top-level `return` that Playwright rejects.
  Both "skip gracefully" wrappers hid the failures.
- Firefox: the manifest only declared `background.service_worker`, which
  Firefox MV3 does not support. The Firefox build now ships
  `background.scripts`, and the worker loads without `importScripts`.
- Hotkey handling is synchronous, so `preventDefault` always runs inside the
  key event's dispatch.
- The badge no longer communicates through `window` CustomEvents, which the
  host page could dispatch to toggle Caveman off.
- `withDefaults` no longer shares nested objects with the defaults, which
  could leak mutations into later merges.

### Removed
- The "Visible injection" toggle. It was stored but never read. The key is
  removed from storage on update.

## [0.3.0] - 2026-05-21

### Added
- Viewport heuristic editor fallback (`viewportEditorFallback` in
  `src/content/site-adapters.js`). When a site adapter's selectors stop
  matching (DOM redesign), the largest visible editable element near the
  viewport bottom is used so injection keeps working.
- DOM mutation watcher (`createDomWatcher`) that keeps the badge in sync
  across SPA route changes and late-mounted editors.
- Selection/Range fallback path in `setContentEditableText`. Used when
  `execCommand("insertText")` returns false, dispatches
  `beforeinput` + `input` so future-proof when browsers drop the legacy API.
- Customizable hotkey bindings. Popup adds a "Customize hotkeys" section
  with a click-to-capture input per binding and a reset button.
- Toast notification on mode cycle or extension toggle via hotkey / badge
  click. Styled in `src/content/badge.css`.
- Preview-before-send panel now renders a visual diff (green spans for
  what Caveman adds, plain for the user's original text). A collapsible
  "Edit before send" textarea still allows full edits.
- Session stats counter alongside lifetime stats. Popup adds Lifetime /
  Session scope toggle in the Token Estimate card. Session counters reset
  at browser/extension startup via `chrome.runtime.onStartup`.
- "How is this estimated?" methodology note in the popup so the numbers
  do not pretend to be tokenizer-exact.
- Per-mode tooltips on the mode picker (hover for one-line description),
  including a description of Wenyan / 文言文 for first-time users.
- ESLint config (`.eslintrc.json`) and `npm run lint:eslint`. Lint step
  skips gracefully when dev-deps are not installed via
  `scripts/run-eslint.js`.
- Playwright e2e scaffold: `playwright.config.js`,
  `tests/e2e/inject.spec.js`, `tests/e2e/fixtures/mock-prompt-page.html`,
  and `npm run test:e2e` (also skips gracefully when dev-deps absent).
- Unit-test coverage for the marker-scan fix (marker beyond legacy 50k cap
  in both head and tail) and the defaults shape (sessionStats, hotkey
  bindings).

### Changed
- Wenyan mode now compresses in the user's own language instead of
  switching the reply to Classical Chinese. Prompt explicitly tells the
  model: keep the input language, apply only the structural compression
  style (drop articles/connectors, omit implied subjects, verbs before
  objects, no filler). Tooltip and marker regex updated.
- `hasMarker` now scans head + tail of the input instead of a single
  leading 50k window. Fixes a regression where a marker pasted near the
  end of a very long prompt was not detected (append placement could
  double-inject).
- Site adapter `findEditor` calls are now wrapped with the viewport
  fallback automatically via `withHeuristic`. Adapter selectors stay
  authoritative; heuristic only fires when they return nothing.
- Service worker `onInstalled` now seeds `hotkeyBindings` and resets
  `sessionStats` on install / update; `onStartup` resets session counters
  on browser launch.
- `npm run lint` now runs syntax check (renamed to `npm run syntax`)
  followed by ESLint. The original syntax-only step is still available
  on its own as `npm run syntax`.

### Added
- Token estimate card in the popup with prompts enhanced, estimated saved
  output tokens, instruction tokens added, and estimated net tokens saved.
- Per-mode output saving rates (Lite 20%, Full 40%, Ultra 60%, Wenyan 65%)
  in `src/shared/token-estimator.js`. Replaces the single
  `assumedOutputSavingPct` knob.
- New `estNetSavedTokens` integer counter in stats.
- Status pill in the popup header that reflects the on/off state at a glance.
- "How it works" and "Before / after" collapsibles in the popup.
- Site adapter helpers: `isProbablyPromptEditor` and `getActiveSite`. The
  generic editor finder now prefers the focused element, filters out
  hidden, disabled, and read-only nodes, and ignores non-text inputs.
- Preview-before-send panel now shows Original, Enhanced, and three buttons
  (Cancel, Send original, Send enhanced). Sending the original does not
  bump token estimates.
- `npm test` runs lightweight Node checks for the prompt builder and the
  token estimator. `npm run check` runs lint plus tests.
- Per-site custom prompts.
- Prepend or append placement for Caveman instructions.
- Optional editable preview before sending.
- Hotkeys: `Ctrl+Shift+M` cycles mode, `Ctrl+Shift+E` toggles the extension.
- Popup language setting for English, Portuguese, Chinese, and Japanese.
- Support entries for Mistral, Qwen, Perplexity, and Poe.
- Better local token estimates for words, punctuation, long tokens, and CJK text.
- Hidden Debug-logging toggle in popup, also activatable via
  `?caveman-debug=1` URL parameter.
- `MAX_INPUT_CHARS = 50000` cap in the prompt builder to bound regex/memory
  cost on pathological inputs.
- Console warnings when the editor or send button cannot be located, so
  DOM breakage is observable in production.
- `TESTING.md` - concrete per-site manual test checklist.
- `PRIVACY.md` - standalone, host-anywhere privacy policy.
- `STORE_LISTING.md` - Chrome Web Store and Firefox AMO submission copy.
- `assets/icon.svg` - vector source for the toolbar icon, rasterized to
  16/32/48/128 PNGs by `scripts/make-icons.py` (uses ImageMagick when
  available, pure-Python fallback otherwise).

### Changed
- Mode instruction strings sharpened to better match the original Caveman
  identity: terse, direct, no filler, no pleasantries, no hedging,
  fragments OK, technical accuracy preserved.
- Marker regex widened to detect (a) the `[Caveman <mode>]` tag,
  (b) any of the four mode instructions verbatim, and (c) the lite-mode
  opening sentence. Closes the paste-from-prior-chat double-prefix gap.
- DeepSeek send-button selector is now scoped to the editor's container,
  with a typed-button preference, to avoid matching unrelated
  `div[role="button"]` elements elsewhere on the page.
- ChatGPT, Claude, and Gemini send-button lookups are now scoped to the
  editor's nearest `form` / toolbar ancestor (page-wide fallback retained).
- On Enter / click when the marker is already present we no longer
  intercept the event - the site sends the already-prefixed text natively.
- Popup gained an `Advanced` collapsible section housing the Debug toggle.

### Security / Privacy
- Reaffirmed in code comments: the content script reads only the editor
  element, never chat history; only numeric counters are persisted.

## [0.1.0] - 2026-04-25

### Added
- Initial Manifest V3 extension scaffold.
- Four Caveman modes: **Lite**, **Full**, **Ultra**, **Wenyan / 文言文**.
- Site adapters for ChatGPT (`chatgpt.com`, `chat.openai.com`),
  Claude (`claude.ai`), Gemini (`gemini.google.com`), and
  DeepSeek (`chat.deepseek.com`).
- Capture-phase Enter-key + send-button click interception with a marker
  to prevent double-injection.
- Floating on-page badge (`CAVEMAN <MODE>`) with click-to-cycle.
- Popup UI: global on/off, mode picker, per-site toggles, badge toggle,
  visible-injection toggle, local stats (prompts enhanced, instruction
  tokens, user-prompt tokens, estimated saved output tokens) with reset.
- Local-only storage via `browser.storage.local`. No backend, no network
  requests, no analytics, no third-party scripts, no remote code.
- README, MIT LICENSE, placeholder dark-stone PNG icon set.

[Unreleased]: ./CHANGELOG.md
[0.3.0]: ./CHANGELOG.md#030---2026-05-21
[0.1.0]: ./CHANGELOG.md#010---2026-04-25
