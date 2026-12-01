# Security policy

## Reporting a vulnerability

Please report security issues privately through
[GitHub security advisories](https://github.com/bakill3/cavemen-web/security/advisories/new),
not in a public issue. You'll get a reply within a few days.

## Scope

Caveman Web runs on AI chat pages and can read the text in the prompt box at
send time. Things we especially want to hear about:

- Any path where prompt text, chat content or page URLs are stored,
  logged or sent anywhere.
- A page being able to trigger extension behavior, for example forging
  `caveman:record` messages or changing settings.
- Settings import accepting data that leads to script execution or
  prototype pollution.
- Content scripts running on hosts outside `manifest.json`.

## Design properties to hold

- API permissions: `storage` only. No `tabs`, `scripting`, `webRequest`.
- No network requests. No remote code. No `eval`.
- On-page UI is built with `textContent` and `createElement`, never by
  interpolating user text into HTML.
- The service worker validates every stats record (numbers only, bounded)
  and accepts messages only from this extension.
