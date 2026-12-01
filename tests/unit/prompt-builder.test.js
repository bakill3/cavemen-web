"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./_load");

const { prompt: p } = load();

test("prepend places marker + instruction before the user text", () => {
  const built = p.build("full", "what is rust ownership", { placement: "prepend" });
  assert.match(built, /^\[Caveman full\] CAVEMAN MODE\./);
  assert.match(built, /\n\n---\nwhat is rust ownership$/);
});

test("append keeps the user text first", () => {
  const built = p.build("ultra", "hi", { placement: "append" });
  assert.match(built, /^hi\n\n---\n\[Caveman ultra\] CAVEMAN ULTRA\./);
});

test("every mode has a distinct instruction that self-detects", () => {
  const seen = new Set();
  for (const mode of ["lite", "full", "ultra", "wenyan"]) {
    const instr = p.PROMPTS[mode];
    assert.ok(instr.length > 40, mode + " instruction is substantive");
    assert.ok(!seen.has(instr), mode + " instruction is unique");
    seen.add(instr);
    assert.equal(p.hasMarker(instr), true, mode + " instruction is detected as a marker");
    assert.equal(p.hasMarker(p.build(mode, "x")), true, mode + " built prompt is detected");
  }
});

test("wenyan keeps the user's language", () => {
  assert.match(p.PROMPTS.wenyan, /SAME LANGUAGE/);
  assert.match(p.PROMPTS.wenyan, /Do NOT switch/);
});

test("all modes preserve code, URLs and errors", () => {
  for (const mode of ["lite", "full", "ultra", "wenyan"]) {
    assert.match(p.PROMPTS[mode], /code/i);
    assert.match(p.PROMPTS[mode], /URLs/);
    assert.match(p.PROMPTS[mode], /errors/);
  }
});

test("hasMarker: tags, openers and legacy opener", () => {
  assert.equal(p.hasMarker("[Caveman full] anything"), true);
  assert.equal(p.hasMarker("[caveman LITE] case-insensitive"), true);
  assert.equal(p.hasMarker("CAVEMAN MODE. blah"), true);
  assert.equal(p.hasMarker("文言文 mode. test"), true);
});

test("hasMarker: no false positives on ordinary text", () => {
  for (const s of ["normal message", "caveman is a cool word", "", null, undefined, "[Caveman] no mode"]) {
    assert.equal(p.hasMarker(s), false, JSON.stringify(s));
  }
});

test("hasMarker scans head and tail of huge input", () => {
  assert.equal(p.hasMarker("x".repeat(60000) + "\n\n---\n[Caveman full] CAVEMAN MODE. tail"), true);
  assert.equal(p.hasMarker("[Caveman ultra] CAVEMAN ULTRA. head\n\n---\n" + "y".repeat(60000)), true);
  assert.equal(p.hasMarker("z".repeat(60000)), false);
});

test("custom prompt overrides the mode and is trimmed", () => {
  assert.equal(p.getInstruction("full", "  custom thing  "), "custom thing");
  assert.equal(p.getInstruction("full", "   "), p.PROMPTS.full);
  assert.match(p.build("lite", "q", { customPrompt: "Be brief." }), /^\[Caveman lite\] Be brief\./);
});

test("unknown mode falls back to full", () => {
  assert.equal(p.getInstruction("nonsense"), p.PROMPTS.full);
});

test("input is capped at MAX_INPUT_CHARS", () => {
  const huge = "x".repeat(p.MAX_INPUT_CHARS + 500);
  const built = p.build("lite", huge, {});
  assert.ok(built.length < p.MAX_INPUT_CHARS + 1000);
});

test("null/undefined user text does not throw", () => {
  assert.match(p.build("full", null), /---\n$/);
  assert.match(p.build("full", undefined), /---\n$/);
});
