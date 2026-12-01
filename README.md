<div align="center">

<img src="docs/banner.svg" alt="Caveman Web: make AI answer shorter. No filler, same substance." width="100%" />

<br />

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/dgbfdhhijdadedocefkaogeobgmgdhaf?label=Chrome%20Web%20Store&logo=googlechrome&logoColor=white&color=c89a4a&labelColor=1d1915)](https://chromewebstore.google.com/detail/caveman-web/dgbfdhhijdadedocefkaogeobgmgdhaf)
[![Users](https://img.shields.io/chrome-web-store/users/dgbfdhhijdadedocefkaogeobgmgdhaf?color=c89a4a&labelColor=1d1915)](https://chromewebstore.google.com/detail/caveman-web/dgbfdhhijdadedocefkaogeobgmgdhaf)
[![CI](https://img.shields.io/github/actions/workflow/status/bakill3/cavemen-web/ci.yml?branch=main&label=CI&labelColor=1d1915)](https://github.com/bakill3/cavemen-web/actions/workflows/ci.yml)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-c89a4a?labelColor=1d1915)](manifest.json)
[![Network requests: 0](https://img.shields.io/badge/network%20requests-0-a6d886?labelColor=1d1915)](PRIVACY.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-c89a4a?labelColor=1d1915)](LICENSE)

**A browser extension that asks ChatGPT, Claude, Gemini and five other AI chat sites to skip the filler.**<br />
One local instruction per message. Nothing stored, nothing sent anywhere, and you can see exactly what it adds.

[**Install for Chrome**](https://chromewebstore.google.com/detail/caveman-web/dgbfdhhijdadedocefkaogeobgmgdhaf) ·
[Firefox / manual install](#install) ·
[How it works](#how-it-works) ·
[Contribute](CONTRIBUTING.md)

<br />

<img src="docs/demo.svg" alt="Animated demo: the prompt gets a [Caveman full] tag and the AI reply shrinks from about 72 to about 26 tokens" width="100%" />

</div>

## Why

AI chat replies are padded. "Great question!", a restated summary, three
hedges, a closing offer to help further. You read all of it to find the two
sentences that matter.

[Caveman](https://github.com/JuliusBrussee/caveman) showed that a short,
blunt instruction fixes most of this for coding agents. Caveman Web brings
the same idea to the chat box most people actually use. Type normally, press
Enter, and the model gets asked to answer like a caveman engineer: terse,
direct, technically exact.

## Features

<table>
<tr>
<td width="50%" valign="top">

**🪨 Four intensities.** Lite trims filler. Full is terse fragments. Ultra
is telegraphic bullets. Wenyan applies 文言文-style compression in your own
language.

**👀 Diff preview.** Optionally see exactly what gets added before sending,
edit it, or send the original. <kbd>Esc</kbd> cancels, <kbd>Ctrl</kbd>+<kbd>Enter</kbd> sends.

**📊 Savings dashboard.** Estimated tokens saved, a 14-day chart, per-site
counts, and a daily streak. Estimates only, labeled as such.

**⌨️ Hotkeys.** <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> cycles mode,
<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>E</kbd> toggles. Both rebindable.

</td>
<td width="50%" valign="top">

**🎛️ Per-site control.** Toggle each site and give any of them its own
custom instruction.

**🔒 Private by construction.** One API permission (`storage`). Zero network
requests. No analytics. Chat text is never stored, and only numbers persist.

**🛟 Survives redesigns.** When a site changes its DOM and selectors miss, a
viewport heuristic finds the prompt box so it keeps working until the
adapter is patched.

**🌗 Light and dark.** Every surface follows your system theme. Popup in
English, Português, 中文 and 日本語.
Export and import your settings as JSON.

</td>
</tr>
</table>

## Screenshots

<table>
<tr>
<td width="50%" align="center"><img src="docs/images/popup.png" alt="Popup in dark mode: savings chart, mode switcher, site toggles" /><br /><sub><b>Popup</b>, dark</sub></td>
<td width="50%" align="center"><img src="docs/images/popup-light.png" alt="Popup in light mode" /><br /><sub><b>Popup</b>, light (follows your system)</sub></td>
</tr>
<tr>
<td colspan="2" align="center"><img src="docs/images/welcome.png" alt="Welcome page hero" /><br /><sub><b>Welcome page</b>, shown once on install</sub></td>
</tr>
<tr>
<td width="50%" align="center"><img src="docs/images/preview.png" alt="Preview dialog showing the added instruction highlighted" /><br /><sub><b>Preview</b>: a diff of exactly what is added</sub></td>
<td width="50%" align="center"><img src="docs/images/modes.png" alt="Mode comparison: normal reply versus Ultra" /><br /><sub><b>Modes</b>: compare side by side</sub></td>
</tr>
</table>

<sub>Screenshots use sample counters. Regenerate them from the real UI with <code>npm run screenshots</code>.</sub>

## Modes

The same question, answered in each style:

> *Why does my React component keep re-rendering?*

| Mode | Example reply | Est. tokens |
|---|---|---:|
| Normal | Great question! Your component is re-rendering because you're creating a new object reference on every render. Since React compares props by reference, it sees the object as changed and renders again. To fix this, you can wrap the object in useMemo… | ~72 |
| **Lite** | Your component re-renders because a new object reference is created on every render. React compares props by reference, so it sees a change. Wrap the object in useMemo to keep the reference stable. | ~43 |
| **Full** | New object ref each render. React compares by reference, sees change, re-renders. Fix: wrap it in useMemo. | ~26 |
| **Ultra** | • New obj ref per render • Ref compare → re-render • Fix: useMemo | ~17 |
| **Wenyan** | Each render, new ref. React compares ref, deems changed, renders anew. useMemo holds ref. | ~20 |

<sub>Hand-written examples to illustrate each mode, counted with the extension's local estimator. Real replies vary, and the model decides how long it answers.</sub>

Every mode tells the model to keep code, commands, paths, URLs, names,
numbers and error messages exact. You can read the exact instruction text
in [`src/shared/prompt-builder.js`](src/shared/prompt-builder.js) or in the
popup under *Instruction sent*.

## How it works

```mermaid
flowchart LR
    A["You press Enter<br/>on a chat site"] --> B{"Already has a<br/>[Caveman …] tag?"}
    B -- yes --> S["Site sends<br/>as-is"]
    B -- no --> C["Add the mode<br/>instruction locally"]
    C --> P{"Preview on?"}
    P -- yes --> D["Show diff:<br/>edit / send / cancel"]
    P -- no --> E["Click the site's<br/>own send button"]
    D --> E
    E --> F["Model answers<br/>shorter"]
    C -. numbers only .-> G[("Local counters<br/>storage.local")]
```

What actually gets sent with *Full* mode and the default placement:

```text
[Caveman full] CAVEMAN MODE. Terse direct prose. No filler. No pleasantries. No hedging.
Fragments OK. Keep full technical accuracy. Preserve code, commands, paths, URLs, names,
numbers, errors, and technical terms exactly. Prefer compact bullets. Say only what matters.

---
Why does my React component keep re-rendering?
```

The `[Caveman …]` tag doubles as a marker, so editing or re-sending a message
never stacks a second instruction. You can also put the instruction *after*
your prompt.

<details>
<summary><b>Under the hood</b></summary>

<br />

- **Content script** intercepts Enter and send-button clicks in the capture
  phase, only inside the detected prompt editor, and skips IME composition
  and <kbd>Shift</kbd>+<kbd>Enter</kbd>.
- **Writes text the way frameworks expect.** It uses the native value setter
  plus `input` events for React textareas, and `insertText` with a
  `beforeinput` and Selection/Range fallback for ProseMirror, Lexical and
  Quill editors.
- **Waits for the send button** to become enabled (frameworks often disable it
  for a frame after programmatic input) instead of giving up.
- **Site adapters are declarative**: an ordered selector list for the editor
  and one for the send button, searched outward from the editor so a generic
  "Send" elsewhere on the page is never clicked. Adding a site is about ten
  lines. See [docs/ADDING_A_SITE.md](docs/ADDING_A_SITE.md).
- **Service worker** owns every counter write through a serialized queue, so
  two tabs sending at once can't overwrite each other. It also shows the
  current mode on the toolbar icon.
- **One site registry** ([`src/shared/sites.js`](src/shared/sites.js))
  feeds defaults, adapters, popup and welcome page. A test fails if it
  drifts from `manifest.json`.

</details>

## Privacy

Caveman Web reads what you're about to send so it can add an instruction.
Then it forgets.

| Stored locally (`storage.local`) | Never stored, never sent |
|---|---|
| On/off, mode, placement, hotkeys | Your prompts |
| Per-site toggles and custom instructions | AI replies |
| Numeric counters: totals, per day (30 days), per site | Chat history |
| Display and language settings | Page URLs, account data |

No backend, no analytics, no third-party scripts, no remote code. Full policy
in [PRIVACY.md](PRIVACY.md).

## Supported sites

| Site | Hosts |
|---|---|
| ChatGPT | `chatgpt.com`, `chat.openai.com` |
| Claude | `claude.ai` |
| Gemini | `gemini.google.com` |
| DeepSeek | `chat.deepseek.com` |
| Mistral Le Chat | `chat.mistral.ai`, `lechat.mistral.ai` |
| Qwen | `chat.qwen.ai` |
| Perplexity | `perplexity.ai`, `www.perplexity.ai` |
| Poe | `poe.com` |

Site broken? [Report it](https://github.com/bakill3/cavemen-web/issues/new?template=site_broken.yml).
It's usually a one-line selector fix.

## Honest limitations

- **It's a request, not a guarantee.** The model chooses how to answer. Replies
  usually get shorter, but not always.
- **The instruction costs input tokens** (about 34 for Lite, up to about 91
  for Wenyan). It pays off when replies are longer than a few sentences.
  Input tokens are also usually cheaper than output.
- **Token numbers are estimates.** A local heuristic, not a provider
  tokenizer. The popup explains the method.
- **The instruction is visible** in your chat history. That's deliberate:
  hidden request rewriting would need far broader permissions.
- **Sites change their pages.** Adapters can break until patched. The viewport
  fallback softens this.

## Install

**Chrome / Edge / Brave / Arc:** [Chrome Web Store](https://chromewebstore.google.com/detail/caveman-web/dgbfdhhijdadedocefkaogeobgmgdhaf)

**From a release zip:** download `caveman-web-<version>-chrome.zip` or
`-firefox.zip` from [Releases](https://github.com/bakill3/cavemen-web/releases).

**From source:**

```sh
git clone https://github.com/bakill3/cavemen-web
```

- *Chromium*: `chrome://extensions` → Developer mode → **Load unpacked** → pick the folder.
- *Firefox*: run `npm run build`, then `about:debugging#/runtime/this-firefox` →
  **Load Temporary Add-on** → pick `dist/caveman-web-<version>-firefox.zip`.
  The Firefox build swaps the service worker for `background.scripts`, which
  Firefox MV3 requires.

## Development

```sh
npm install
npx playwright install chromium

npm run check      # ESLint (zero warnings) + 45 unit tests
npm run test:e2e   # 22 tests: real extension in Chromium, mock chat pages, no network
npm run build      # store-ready zips for Chrome and Firefox in dist/
```

The e2e suite loads the unpacked extension and serves local fixtures at
the real URLs (`https://chatgpt.com/`, `https://chat.deepseek.com/`…), so
manifest matching, the service worker and the content scripts all run for
real. CI runs everything on every push, and pushing a `v*` tag publishes a
GitHub Release with both zips.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the code map and ground rules, and
[TESTING.md](TESTING.md) for the manual per-site checklist.

## Roadmap

- [ ] More sites: Grok, Microsoft Copilot, HuggingChat
- [ ] Per-site default mode
- [ ] User-added sites through optional host permissions
- [ ] Firefox Add-ons listing

Ideas welcome in [issues](https://github.com/bakill3/cavemen-web/issues/new/choose).

## FAQ

<details>
<summary><b>Does this make my subscription cheaper?</b></summary>
<br />
Not directly. On a flat-rate plan it saves reading time, and you may hit
usage limits later. On metered APIs the idea carries over, but this
extension only works in chat websites.
</details>

<details>
<summary><b>Will answers get worse?</b></summary>
<br />
Every mode explicitly tells the model to keep technical facts, code, numbers
and errors exact. Ultra keeps important warnings. If a reply is too terse,
switch to Lite with one hotkey.
</details>

<details>
<summary><b>Why not rewrite the request invisibly?</b></summary>
<br />
That needs network-level permissions over your chat traffic. A visible,
one-line instruction you can inspect is easier to trust.
</details>

<details>
<summary><b>Wenyan? Will it answer in Chinese?</b></summary>
<br />
No. Wenyan borrows the <i>structure</i> of Classical Chinese (no articles,
implied subjects, maximum density) and applies it in the language you wrote in.
</details>

<details>
<summary><b>Store listing slides</b></summary>
<br />

| | |
|---|---|
| ![slide 1](assets/caveman_web_slide1_hero.png) | ![slide 2](assets/caveman_web_slide2_hero.png) |
| ![slide 3](assets/caveman_web_slide3_hero.png) | ![slide 4](assets/caveman_web_slide4_hero.png) |
| ![slide 5](assets/caveman_web_slide5_hero.png) | |

</details>

## Credits

Inspired by [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman),
the original "fewer words, same substance" tool for coding agents.

## License

[MIT](LICENSE)

<div align="center">
<br />
<sub>Fewer words. Same substance. 🪨</sub>
<br /><br />
<a href="https://star-history.com/#bakill3/cavemen-web&Date"><img src="https://api.star-history.com/svg?repos=bakill3/cavemen-web&type=Date&theme=dark" alt="Star history" width="520" /></a>
</div>
