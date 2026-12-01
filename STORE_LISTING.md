# Store Listing Copy - Caveman Web

Drop-in copy for the Chrome Web Store and Firefox AMO submission forms.
Honest marketing language only. No guarantees about token savings.

---

## Chrome Web Store

### Short description (132 char max)
> Ask supported AI chat sites to answer in shorter, more direct prose.

### Detailed description

> Ask supported AI chat sites to respond in terse Caveman-style prose. Local only.
>
> Tired of AI models burying the answer in fluff? Caveman Web helps you ask for
> shorter, more direct replies by adding a small instruction to your prompt
> before it is sent.
>
> When you press Enter or click send on a supported AI chat site, Caveman Web
> prepends an instruction such as:
> *"Use terse direct prose. No filler. Keep full technical accuracy."*
>
> That is all it does. The model still decides how to respond.
>
> **Modes:**
> - **Lite:** gentle nudge toward concise answers.
> - **Full:** classic Caveman mode — terse, accurate, no filler.
> - **Ultra:** maximum compression, bullets only.
> - **Wenyan / 文言文:** classical-Chinese structure, applied in your own language.
>
> **Caveman Web is honest about its limits:**
> - It is not a magic compressor.
> - It does not guarantee token savings.
> - It does not modify model output after the fact.
> - It does not intercept network traffic.
> - It does not reduce your bill automatically.
>
> **Privacy:**
> - No backend.
> - No analytics.
> - No telemetry.
> - No third-party scripts.
> - No chat storage.
> - No network requests from the extension.
>
> Your prompt text is read only long enough to add the selected Caveman
> instruction before sending. Settings and numeric usage counters stay locally
> in your browser.
>
> **Supported sites:**
> - ChatGPT: chatgpt.com, chat.openai.com
> - Claude: claude.ai
> - Gemini: gemini.google.com
> - DeepSeek: chat.deepseek.com
> - Mistral: chat.mistral.ai, lechat.mistral.ai
> - Qwen: chat.qwen.ai
> - Perplexity: perplexity.ai
> - Poe: poe.com

### Category recommendation
- **Primary:** Productivity
- **Secondary:** Workflow & Planning Tools

### Permission justifications (single sentence each)

| Permission | Justification |
|---|---|
| `storage` | Saves your on/off toggle, mode choice, per-site preferences, optional custom prompts, and numeric usage counters locally. |
| Host permissions on the supported chat sites | Lets the content script add the selected instruction to your message on each supported site before it is sent. |

### Screenshot captions (5)

1. **The popup.** On/off, modes, per-site toggles, custom prompts, and local-only stats.
2. **Caveman ON.** A small badge shows the active mode in the corner of supported chat sites.
3. **Before and after.** A normal prompt vs. one prefixed with the Caveman Full instruction.
4. **Estimates, not promises.** Local token estimate card with a clear "estimates only" disclaimer.
5. **Local-only privacy.** DevTools Network panel showing zero outgoing requests from the extension.

---

## Firefox Add-ons (AMO)

### Summary (250 char max for AMO)
> Ask supported AI chat sites to answer in shorter, more direct prose. Pick a mode, add per-site custom prompts, preview before sending, and keep everything local. No tracking, no chat storage, no backend.

### Detailed description (use the Chrome detailed description above; AMO accepts longer text)

### Category recommendation
- **Primary:** Other / Productivity
- **Tags:** ai, prompt, productivity, privacy, terse

### Permission justifications

Same as the Chrome table above. AMO reviewers usually want one paragraph per
host permission. Use this template per host:

> The content script runs on the supported chat site so it can read the
> message you are about to send from the input box, add the selected Caveman
> instruction, and trigger the site's own send button. The script does not
> read chat history or any other DOM region.

### Privacy summary (AMO has a dedicated field)

> Caveman Web does not collect, transmit, or sell any data. Settings,
> optional custom prompts, and aggregate counters are stored locally via
> `browser.storage.local`. The extension never reads chat history, never
> makes network requests, and bundles no third-party scripts. See
> [PRIVACY.md](PRIVACY.md).

### Source-code link

Reviewers will ask. Point to the public repo and tag the exact release commit.

---

## Credits

Inspired by [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman),
the developer-tool version of the idea.
