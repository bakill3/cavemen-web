"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./_load");

const { tokens: t, samples } = load();

test("empty input is zero tokens", () => {
  assert.equal(t.estimate(""), 0);
  assert.equal(t.estimate("   "), 0);
  assert.equal(t.estimate(null), 0);
});

test("words and punctuation are counted", () => {
  assert.ok(t.estimate("hello world") >= 2);
  assert.ok(t.estimate("hello, world!") > t.estimate("hello world"));
});

test("CJK is counted per character", () => {
  assert.ok(t.estimate("你好世界") >= 4);
  assert.ok(t.estimate("こんにちは") >= 5);
});

test("long words cost more than short ones", () => {
  assert.ok(t.estimate("internationalization") > t.estimate("cat"));
});

test("estimate is monotonic for appended text", () => {
  const a = "The quick brown fox";
  assert.ok(t.estimate(a + " jumps over the lazy dog") > t.estimate(a));
});

test("per-mode saving rates", () => {
  assert.equal(t.savingPct("lite"), 0.20);
  assert.equal(t.savingPct("full"), 0.40);
  assert.equal(t.savingPct("ultra"), 0.60);
  assert.equal(t.savingPct("wenyan"), 0.65);
  assert.equal(t.savingPct("bogus"), 0.40);
});

test("saving rates increase with intensity", () => {
  const order = ["lite", "full", "ultra", "wenyan"].map(t.savingPct);
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1]);
});

test("fromChars ~ chars/4", () => {
  assert.equal(t.fromChars(0), 0);
  assert.equal(t.fromChars(40), 10);
  assert.equal(t.fromChars(undefined), 0);
});

test("illustrative samples get shorter as intensity rises", () => {
  const n = t.estimate(samples.normal);
  const lite = t.estimate(samples.lite);
  const full = t.estimate(samples.full);
  const ultra = t.estimate(samples.ultra);
  assert.ok(n > lite && lite > full && full > ultra, `${n} > ${lite} > ${full} > ${ultra}`);
});
