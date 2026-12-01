// Generates the animated README art:
//   docs/banner.svg  hero banner
//   docs/demo.svg    looping chat demo (prompt tagged, reply shrinks)
//
//   node scripts/make-readme-art.js
//
// Text and token counts come from the extension's own samples and estimator,
// so the art can't drift from what the popup shows. Pure CSS keyframes, so the
// animation plays inside GitHub's <img> rendering (no scripts allowed there).
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const ctx = vm.createContext({ console });
ctx.globalThis = ctx;
for (const f of ["sites.js", "defaults.js", "token-estimator.js", "prompt-builder.js", "samples.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, "src/shared", f), "utf8"), ctx);
}
const { samples, tokens, sites } = ctx.CavemanWeb;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const SANS = "Inter, 'SF Pro Display', 'Segoe UI Variable Display', 'Segoe UI', -apple-system, Roboto, Helvetica, Arial, sans-serif";
const MONO = "'Geist Mono', 'JetBrains Mono', 'SF Mono', ui-monospace, Menlo, Consolas, monospace";

// Palette, matching the popup's dark theme.
const C = {
  bg: "#09090b",
  surface: "#111113",
  surface2: "#18181b",
  line: "rgba(255,255,255,0.08)",
  line2: "rgba(255,255,255,0.14)",
  text: "#fafafa",
  text2: "#d4d4d8",
  muted: "#a1a1aa",
  faint: "#63636b",
  accent: "#fbbf24",
  accent2: "#fb923c",
  ok: "#4ade80"
};

const CAIRN = `<ellipse cx="12" cy="17.6" rx="7.2" ry="3.1"/><ellipse cx="11.4" cy="11.6" rx="5" ry="2.5"/><ellipse cx="12.3" cy="6.6" rx="3" ry="1.9"/>`;

const LONG_TOK = tokens.estimate(samples.normal);
const SHORT_TOK = tokens.estimate(samples.full);
const SAVING = Math.round((1 - SHORT_TOK / LONG_TOK) * 100);

function wrap(text, max) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max) { lines.push(cur); cur = w; } else { cur = (cur + " " + w).trim(); }
  }
  if (cur) lines.push(cur);
  return lines;
}

const commonDefs = `
    <linearGradient id="gAccent" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.accent}"/><stop offset="1" stop-color="${C.accent2}"/></linearGradient>
    <radialGradient id="gGlow" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="${C.accent}" stop-opacity=".16"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient>
    <pattern id="pGrid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#fff" stroke-opacity=".045"/></pattern>
    <radialGradient id="gMask" cx="50%" cy="0%" r="85%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <mask id="mGrid"><rect width="100%" height="100%" fill="url(#gMask)"/></mask>`;

function backdrop(W, H) {
  return `<rect width="${W}" height="${H}" rx="24" fill="${C.bg}"/>
  <rect width="${W}" height="${H}" rx="24" fill="url(#pGrid)" mask="url(#mGrid)"/>
  <rect width="${W}" height="${H}" rx="24" fill="url(#gGlow)"/>`;
}

// ---------------------------------------------------------------- demo.svg

function demo() {
  const W = 960, H = 480, CYCLE = 11; // seconds
  const longLines = wrap(samples.normal, 76);
  const shortLines = wrap(samples.full, 52);
  const pct = (n) => n.toFixed(2) + "%";

  const css = [];
  let id = 0;
  // Keyframes for a cover rect sliding off a line between `a`% and `b`%.
  function curtain(a, b, dist) {
    const name = "c" + id++;
    css.push(`@keyframes ${name}{0%,${pct(a)}{transform:translateX(0)}${pct(b)},100%{transform:translateX(${dist}px)}}`);
    return `animation:${name} ${CYCLE}s linear infinite`;
  }

  const areaX = 48, areaY = 164, areaW = 864, areaH = 220;
  const AREA = C.surface2;

  const longRows = longLines.map((line, i) => {
    const y = areaY + 54 + i * 26;
    const a = 22 + i * 3.6, b = a + 3.4;
    return `<text x="${areaX + 22}" y="${y}" class="long">${esc(line)}</text>` +
      `<rect x="${areaX + 16}" y="${y - 19}" width="${areaW}" height="26" fill="${AREA}" style="${curtain(a, b, areaW)}"/>`;
  }).join("\n        ");

  const shortRows = shortLines.map((line, i) => {
    const y = areaY + 64 + i * 32;
    const a = 63 + i * 7, b = a + 6.5;
    return `<text x="${areaX + 22}" y="${y}" class="short">${esc(line)}</text>` +
      `<rect x="${areaX + 16}" y="${y - 22}" width="${areaW}" height="32" fill="${AREA}" style="${curtain(a, b, areaW)}"/>`;
  }).join("\n        ");

  const longEnd = 22 + longLines.length * 3.6;
  const shortEnd = 63 + shortLines.length * 7;

  css.push(
    `@keyframes scene{0%{opacity:0}3%,93%{opacity:1}99%,100%{opacity:0}}`,
    `@keyframes qcurtain{0%,4%{transform:translateX(0)}15%,100%{transform:translateX(640px)}}`,
    `@keyframes qshift{0%,17%{transform:translateX(0)}21%,100%{transform:translateX(132px)}}`,
    `@keyframes tag{0%,18%{opacity:0;transform:scale(.85)}22%,100%{opacity:1;transform:scale(1)}}`,
    `@keyframes badge{0%,18%{opacity:.4}22%,100%{opacity:1}}`,
    `@keyframes longfade{0%,${pct(longEnd + 6)}{opacity:1;transform:translateY(0)}${pct(longEnd + 12)},100%{opacity:0;transform:translateY(-12px)}}`,
    `@keyframes meter{0%,22%{transform:scaleX(0)}${pct(longEnd)},${pct(longEnd + 10)}{transform:scaleX(1)}${pct(shortEnd)},100%{transform:scaleX(${(SHORT_TOK / LONG_TOK).toFixed(3)})}}`,
    `@keyframes tokA{0%,22%{opacity:0}24%,${pct(longEnd + 10)}{opacity:1}${pct(longEnd + 12)},100%{opacity:0}}`,
    `@keyframes tokB{0%,${pct(longEnd + 12)}{opacity:0}${pct(longEnd + 14)},100%{opacity:1}}`,
    `@keyframes saved{0%,${pct(shortEnd)}{opacity:0;transform:translateY(6px)}${pct(shortEnd + 3)},100%{opacity:1;transform:translateY(0)}}`,
    `@media (prefers-reduced-motion: reduce){*{animation:none!important}.lt,.tA{display:none}}`
  );

  // User bubble: the tag pops in at its left edge and the question slides right.
  const bx = 264, by = 96, bw = 648, bh = 52;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Animated demo: Caveman Web tags a prompt and the AI reply shrinks from about ${LONG_TOK} to about ${SHORT_TOK} estimated tokens">
  <title>Caveman Web demo</title>
  <style>
    ${css.join("\n    ")}
    .scene{animation:scene ${CYCLE}s linear infinite}
    .long{font:400 15px ${SANS};fill:${C.muted}}
    .short{font:500 17px ${MONO};fill:${C.text}}
    .lbl{font:600 12px ${SANS};fill:${C.faint}}
    .q{font:500 16px ${SANS};fill:${C.bg}}
    .tag{font:600 13px ${MONO};fill:#1a1209}
    .mono{font:500 13px ${MONO}}
  </style>
  <defs>${commonDefs}
    <clipPath id="qclip"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="16"/></clipPath>
    <clipPath id="aclip"><rect x="${areaX}" y="${areaY}" width="${areaW}" height="${areaH}" rx="16"/></clipPath>
  </defs>

  ${backdrop(W, H)}
  <rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="20" fill="${C.surface}" fill-opacity=".86" stroke="${C.line2}"/>

  <g fill="${C.line2}"><circle cx="50" cy="50" r="5.5"/><circle cx="68" cy="50" r="5.5"/><circle cx="86" cy="50" r="5.5"/></g>
  <text x="${W / 2}" y="54.5" text-anchor="middle" class="mono" fill="${C.faint}">chat · any supported site</text>
  <g style="animation:badge ${CYCLE}s linear infinite">
    <rect x="${W - 192}" y="36" width="144" height="28" rx="14" fill="${C.surface2}" stroke="${C.line2}"/>
    <circle cx="${W - 175}" cy="50" r="7" fill="${C.accent}" fill-opacity=".18"/>
    <circle cx="${W - 175}" cy="50" r="3.5" fill="${C.accent}"/>
    <text x="${W - 163}" y="54.5" style="font:600 12px ${SANS}" fill="${C.muted}">Caveman · <tspan fill="${C.text}">Full</tspan></text>
  </g>
  <line x1="24" x2="${W - 24}" y1="76" y2="76" stroke="${C.line}"/>

  <g class="scene">
    <!-- user prompt -->
    <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="16" fill="${C.text}"/>
    <g clip-path="url(#qclip)">
      <g style="animation:tag ${CYCLE}s cubic-bezier(.3,1.3,.5,1) infinite;transform-box:fill-box;transform-origin:center">
        <rect x="${bx + 14}" y="${by + 13}" width="122" height="26" rx="7" fill="${C.accent}"/>
        <text x="${bx + 24}" y="${by + 31}" class="tag">[Caveman full]</text>
      </g>
      <g style="animation:qshift ${CYCLE}s cubic-bezier(.4,0,.2,1) infinite">
        <text x="${bx + 20}" y="${by + 32}" class="q">${esc(samples.question)}</text>
      </g>
      <rect x="${bx + 8}" y="${by + 6}" width="${bw}" height="40" fill="${C.text}" style="animation:qcurtain ${CYCLE}s steps(40) infinite"/>
    </g>

    <!-- assistant reply -->
    <rect x="${areaX}" y="${areaY}" width="${areaW}" height="${areaH}" rx="16" fill="${AREA}" stroke="${C.line}"/>
    <text x="${areaX + 22}" y="${areaY + 30}" class="lbl">Assistant</text>
    <g clip-path="url(#aclip)">
      <g class="lt" style="animation:longfade ${CYCLE}s ease-in infinite">
        ${longRows}
      </g>
      <g style="animation:tokB ${CYCLE}s linear infinite">
        ${shortRows}
      </g>
    </g>

    <!-- meter -->
    <text x="48" y="${H - 54}" class="lbl">Reply length</text>
    <rect x="148" y="${H - 63}" width="560" height="8" rx="4" fill="${C.surface2}" stroke="${C.line}"/>
    <rect x="148" y="${H - 63}" width="560" height="8" rx="4" fill="url(#gAccent)" style="transform-box:fill-box;transform-origin:left;animation:meter ${CYCLE}s cubic-bezier(.4,0,.2,1) infinite"/>
    <text x="724" y="${H - 54}" class="mono tA" fill="${C.muted}" style="animation:tokA ${CYCLE}s linear infinite">~${LONG_TOK} tok</text>
    <text x="724" y="${H - 54}" class="mono" fill="${C.ok}" style="animation:tokB ${CYCLE}s linear infinite">~${SHORT_TOK} tok</text>
    <g style="animation:saved ${CYCLE}s ease-out infinite">
      <rect x="826" y="${H - 74}" width="86" height="28" rx="14" fill="${C.ok}" fill-opacity=".12"/>
      <text x="869" y="${H - 55}" text-anchor="middle" class="mono" fill="${C.ok}" style="font-weight:600">−${SAVING}%</text>
    </g>
  </g>
</svg>
`;
}

// -------------------------------------------------------------- banner.svg

function banner() {
  const W = 1280, H = 460;
  let cx = 96;
  const chipSvg = sites.list.map((s) => {
    const w = s.name.length * 7 + 31;
    const g = `<g><rect x="${cx}" y="352" width="${w}" height="30" rx="15" fill="${C.surface}" stroke="${C.line2}"/>` +
      `<circle cx="${cx + 14}" cy="367" r="3.5" fill="${s.color}"/>` +
      `<text x="${cx + 24}" y="371.5" style="font:500 12.5px ${SANS}" fill="${C.text2}">${esc(s.name)}</text></g>`;
    cx += w + 6;
    return g;
  }).join("\n  ");

  // Right side: a reply card whose grey lines collapse into two accent lines.
  const lineW = [336, 316, 330, 290, 322, 304, 190];
  const goldW = [280, 176];
  const CYCLE = 7;
  const css = [];
  const lines = lineW.map((w, i) => {
    const name = "l" + i;
    const a = 6 + i * 3, b = 46 + i * 1.5;
    css.push(`@keyframes ${name}{0%,${a}%{transform:scaleX(0);opacity:1}${a + 5}%,${b}%{transform:scaleX(1);opacity:1}${b + 8}%,100%{transform:scaleX(1);opacity:0}}`);
    return `<rect x="836" y="${172 + i * 22}" width="${w}" height="8" rx="4" fill="${C.line2}" style="transform-box:fill-box;transform-origin:left;animation:${name} ${CYCLE}s cubic-bezier(.2,.8,.2,1) infinite"/>`;
  }).join("\n  ");
  const gold = goldW.map((w, i) => {
    const name = "g" + i;
    const a = 64 + i * 6;
    css.push(`@keyframes ${name}{0%,${a}%{transform:scaleX(0)}${a + 7}%,95%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}`);
    return `<rect x="836" y="${186 + i * 28}" width="${w}" height="12" rx="6" fill="url(#gAccent)" style="transform-box:fill-box;transform-origin:left;animation:${name} ${CYCLE}s cubic-bezier(.2,.8,.2,1) infinite"/>`;
  }).join("\n  ");
  css.push(
    `@keyframes tagin{0%,58%{opacity:0;transform:translateY(4px)}63%,95%{opacity:1;transform:none}100%{opacity:0}}`,
    `@keyframes tokA{0%,56%{opacity:1}60%,100%{opacity:0}}`,
    `@keyframes tokB{0%,60%{opacity:0}66%,95%{opacity:1}100%{opacity:0}}`,
    `@keyframes ping{0%{transform:scale(1);opacity:.6}80%,100%{transform:scale(3);opacity:0}}`,
    `@media (prefers-reduced-motion: reduce){*{animation:none!important}}`
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Caveman Web. Fewer words, same substance. Makes AI chat answers shorter.">
  <title>Caveman Web</title>
  <style>
    ${css.join("\n    ")}
  </style>
  <defs>${commonDefs}
    <linearGradient id="gHead" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.accent}"/><stop offset=".75" stop-color="${C.accent2}"/></linearGradient>
    <linearGradient id="gMark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.accent}"/><stop offset="1" stop-color="${C.accent2}"/></linearGradient>
  </defs>

  ${backdrop(W, H)}

  <!-- brand -->
  <g transform="translate(96 64)">
    <rect width="34" height="34" rx="10" fill="url(#gMark)"/>
    <g transform="translate(6 6) scale(.92)" fill="#1a1209" fill-opacity=".9">${CAIRN}</g>
    <text x="48" y="23" style="font:600 18px ${SANS};letter-spacing:-.3px" fill="${C.text}">Caveman Web</text>
    <rect x="172" y="5" width="140" height="24" rx="12" fill="none" stroke="${C.line2}"/>
    <circle cx="187" cy="17" r="3.5" fill="${C.ok}" style="transform-box:fill-box;transform-origin:center;animation:ping 2s ease-out infinite"/>
    <circle cx="187" cy="17" r="3.5" fill="${C.ok}"/>
    <text x="198" y="21.5" style="font:500 12px ${SANS}" fill="${C.muted}">browser extension</text>
  </g>

  <text x="92" y="196" style="font:700 76px ${SANS};letter-spacing:-3.6px" fill="${C.text}">Fewer words.</text>
  <text x="92" y="276" style="font:700 76px ${SANS};letter-spacing:-3.6px" fill="url(#gHead)">Same substance.</text>
  <text x="96" y="322" style="font:400 19px ${SANS};letter-spacing:-.2px" fill="${C.muted}">Makes ChatGPT, Claude &amp; co. skip the filler. Local-only, zero network requests.</text>
  ${chipSvg}

  <!-- reply card -->
  <rect x="804" y="104" width="400" height="280" rx="20" fill="${C.surface}" fill-opacity=".9" stroke="${C.line2}"/>
  <text x="836" y="146" style="font:600 12px ${SANS}" fill="${C.faint}">AI reply</text>
  <g style="animation:tagin ${CYCLE}s ease-out infinite">
    <rect x="1068" y="128" width="108" height="26" rx="13" fill="${C.accent}" fill-opacity=".14"/>
    <text x="1122" y="145.5" text-anchor="middle" style="font:600 11.5px ${MONO}" fill="${C.accent}">caveman · full</text>
  </g>
  ${lines}
  ${gold}
  <line x1="836" x2="1172" y1="340" y2="340" stroke="${C.line}"/>
  <text x="836" y="364" style="font:500 12px ${SANS}" fill="${C.faint}">reply length</text>
  <text x="1172" y="364" text-anchor="end" style="font:500 12.5px ${MONO};animation:tokA ${CYCLE}s linear infinite" fill="${C.muted}">~${LONG_TOK} tok</text>
  <text x="1172" y="364" text-anchor="end" style="font:600 12.5px ${MONO};animation:tokB ${CYCLE}s linear infinite" fill="${C.ok}">~${SHORT_TOK} tok · −${SAVING}%</text>
</svg>
`;
}

fs.mkdirSync(path.join(root, "docs"), { recursive: true });
fs.writeFileSync(path.join(root, "docs/demo.svg"), demo());
fs.writeFileSync(path.join(root, "docs/banner.svg"), banner());
console.log("docs/demo.svg, docs/banner.svg");
