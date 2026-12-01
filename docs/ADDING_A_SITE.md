# Fixing or adding a site

Caveman Web needs two things from a chat page: the **prompt editor** and the
**send button**. Each site describes how to find them in
[`src/content/site-adapters.js`](../src/content/site-adapters.js).

## A site broke

1. Open the site, turn on **Settings → Advanced → Debug logging** in the
   popup (or add `?caveman-debug=1` to the URL), reload.
2. Try to send. The console shows `editor not found` or
   `send button not found or stayed disabled`.
3. Right-click the input → **Inspect**. Note the tag, `id`, `role`,
   `aria-label`, `data-testid`, `contenteditable`. Do the same for the send
   button.
4. Put the new selector **first** in that site's list. Keep the old ones
   below it so older layouts (and A/B tests) still work.
5. Reload the extension, test with the checklist in [TESTING.md](../TESTING.md),
   add a CHANGELOG line, open a PR.

While a selector is broken, a viewport heuristic picks the largest visible
editor near the bottom of the screen, so injection often keeps working.
That's a safety net. Still fix the selector.

## Adding a new site

**1. Register it** in [`src/shared/sites.js`](../src/shared/sites.js):

```js
{
  key: "grok",
  name: "Grok",
  color: "#111111",
  hosts: ["grok.com"],
  url: "https://grok.com/"
}
```

Defaults, the popup, the welcome page and the per-site toggles all pick this
up automatically.

**2. Describe the page** in `site-adapters.js`:

```js
defineAdapter({
  key: "grok",
  editor: ['textarea[aria-label*="Ask" i]', 'div[contenteditable="true"]'],
  send: ['button[type="submit"]', 'button[aria-label*="Submit" i]']
}),
```

`editor` and `send` take selector lists, tried in order. Send-button
selectors are searched near the editor first (its form, then a few parent
levels), then the whole page, so a generic `button[type="submit"]` won't grab
an unrelated button. Either can also be a function when a site needs
custom logic. DeepSeek's adapter is the example.

If the site uses a plain textarea or contenteditable, `editor: genericEditor`
and `send: GENERIC_SEND` often just work.

**3. Grant access** in [`manifest.json`](../manifest.json): add
`https://<host>/*` to both `host_permissions` and `content_scripts[0].matches`.

**4. Run `npm test`.** It fails if the registry, the manifest and the
adapters disagree.

> Adding a host permission makes Chrome ask existing users to approve the
> update, and the extension stays disabled until they do. Group new sites
> into one release.
