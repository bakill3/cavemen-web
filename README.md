# Caveman Web

Caveman Web asks supported AI chat sites to answer in shorter, more direct
prose. It adds a local instruction before your message so the site cuts
filler and keeps substance.

[Visit/Install Chrome Extension](https://chromewebstore.google.com/detail/caveman-web/dgbfdhhijdadedocefkaogeobgmgdhaf?authuser=0&hl=en) 

No backend. No analytics. No chat storage.

## Screenshots

| Slide | Preview |
| --- | --- |
| 1 | ![Caveman Web hero slide 1](assets/caveman_web_slide1_hero.png) |
| 2 | ![Caveman Web hero slide 2](assets/caveman_web_slide2_hero.png) |
| 3 | ![Caveman Web hero slide 3](assets/caveman_web_slide3_hero.png) |
| 4 | ![Caveman Web hero slide 4](assets/caveman_web_slide4_hero.png) |
| 5 | ![Caveman Web hero slide 5](assets/caveman_web_slide5_hero.png) |

## What it does

- Reads the message you are about to send.
- Adds a short Caveman instruction in front of (or after) it, locally.
- Asks the site to send the combined text.
- Increments a few numeric counters for the popup.

## What it does not do

- It does not guarantee token savings. The model decides how to answer.
- It does not compress responses after the model replies.
- It does not edit chat history or read previous messages.
- It does not make network requests of its own.
- It does not rewrite outgoing requests at the network layer. That would
  need broader permissions.

## Why it exists

The reference Caveman idea (developer tool by JuliusBrussee) is great for
people working in code. Most users live in the chat box of a web-based AI
assistant. Caveman Web brings the "fewer words, same substance" idea to
those websites. See the Supported sites section below for the current list.

## Modes

| Mode | Tone |
|---|---|
| Lite | Concise, natural grammar, no filler. |
| Full | Terse direct prose, fragments OK, no hedging. |
| Ultra | Telegraphic, drop articles, bullets only. |
| Wenyan 文言文 | Classical-style terseness for fans of the form. |

You can also write a per-site custom prompt that overrides the mode text.

## Before / after

Normal:
> Your React component is re-rendering because you create a new object
> reference on each render. React sees it as changed and renders again.

Caveman:
> New object ref each render. React sees change. Re-render. Use useMemo.

Normal:
> The issue is probably that your token expiry check is not validating
> the expiration timestamp correctly.

Caveman:
> Token expiry check wrong. Compare timestamp correctly. Add expired-token test.

## Token estimate

The popup shows local-only estimates:

- prompts enhanced
- estimated saved output tokens
- instruction tokens added
- estimated net tokens saved

The numbers come from a simple heuristic (~4 characters per token, plus
per-mode output saving rates: Lite 20%, Full 40%, Ultra 60%, Wenyan 65%).
They are honest estimates, not measurements. No prompt or response text is
stored.

## Supported sites

- ChatGPT (chatgpt.com, chat.openai.com)
- Claude (claude.ai)
- Gemini (gemini.google.com)
- DeepSeek (chat.deepseek.com)
- Mistral (chat.mistral.ai, lechat.mistral.ai)
- Qwen (chat.qwen.ai)
- Perplexity (perplexity.ai)
- Poe (poe.com)

## Features

- Lite, Full, Ultra, and Wenyan modes
- Per-site on/off switches
- Per-site custom prompts
- Put the instruction before or after your prompt
- Optional preview before sending — shows a diff so you can see exactly
  what Caveman adds (green = added)
- Badge on supported sites + toast when mode changes via hotkey or click
- Hotkeys, customizable from the popup:
  - default `Ctrl+Shift+M` cycles mode
  - default `Ctrl+Shift+E` toggles Caveman Web
- Stats card with Lifetime / Session scopes (session = since last reset)
- "How is this estimated?" methodology note so the numbers don't pretend
  to be tokenizer-exact
- Resilient editor detection: when site selectors break, a viewport
  heuristic picks the largest visible editor near the bottom
- Future-proof DOM writes: Selection/Range fallback in case browsers
  drop `execCommand`
- Popup UI in English, Portuguese, Chinese, and Japanese

## Known limitations

- Sites change their DOM. When that happens, injection may stop working
  on a site until the adapter is updated. See
  [`src/content/site-adapters.js`](src/content/site-adapters.js).
- The token estimate is a heuristic. Real provider tokenizers differ.
- The model still chooses how to answer. Some replies stay long.

## Install locally

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Click Load unpacked.
4. Pick this folder.
5. Pin the extension and open a supported chat site.

Firefox temporary install:

1. Open `about:debugging#/runtime/this-firefox`.
2. Click Load Temporary Add-on.
3. Pick `manifest.json`.

## Privacy

Settings and counters are stored in `browser.storage.local`.

Stored:

- on/off
- selected mode
- site toggles
- custom prompt text
- display settings
- numeric counters

Not stored:

- prompts
- AI replies
- chat history
- account data
- page URLs

See [PRIVACY.md](PRIVACY.md).

## Development

Run the syntax check + ESLint (lint step skips silently if `npm install`
has not been run, so contributors are never blocked):

```sh
npm run lint
```

Run the unit checks for prompt builder, token estimator, and defaults:

```sh
npm test
```

Both in one shot:

```sh
npm run check
```

Run the Playwright e2e suite (requires `npm install && npx playwright
install chromium`):

```sh
npm run test:e2e
```

Regenerate icons:

```sh
npm run icons
```

Most site breakage lives in `src/content/site-adapters.js`. When the
selectors stop matching a site, the viewport heuristic in
`viewportEditorFallback` keeps injection working until you patch the
adapter — but the heuristic is a safety net, not a replacement, so still
update the selector.

## Credits

Inspired by [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman),
the developer-tool version of the idea. This extension brings the same
"fewer words, same substance" concept to regular AI chat websites.

## License

MIT.
