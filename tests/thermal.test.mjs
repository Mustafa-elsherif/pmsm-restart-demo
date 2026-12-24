import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXAMPLES, predict } from "../thermal.mjs";

const model = JSON.parse(readFileSync(new URL("../model.json", import.meta.url)));

// The page's numbers before the code was moved into thermal.mjs, for the three examples at 30 minutes.
const BEFORE = JSON.parse(readFileSync(new URL("./before.json", import.meta.url)));

test("the examples give the same numbers as the original page", () => {
  for (const [name, row] of Object.entries(EXAMPLES)) {
    const got = predict(model, row, 30);
    assert.deepEqual({ estimate: got.estimate, low: got.low, high: got.high }, BEFORE[name], name);
  }
});

test("the interval narrows as the unknown start fades", () => {
  for (const row of Object.values(EXAMPLES)) {
    const { history } = predict(model, row, 120);
    const width = history.map((h) => h.high - h.low);
    // Values are rounded to 0.1 °C, so two neighbours may differ by one rounding step.
    for (let i = 1; i < width.length; i++) assert.ok(width[i] <= width[i - 1] + 0.11);
    assert.ok(width.at(-1) < 0.05 * width[0] + 2 * model.margin + 0.2);
  }
});

test("the estimate sits in the middle of its interval", () => {
  const got = predict(model, EXAMPLES.heavy, 45);
  for (const h of got.history) assert.ok(h.low <= h.estimate && h.estimate <= h.high);
});

test("heavy load runs hotter than a stopped motor", () => {
  assert.ok(predict(model, EXAMPLES.heavy, 120).estimate > predict(model, EXAMPLES.stopped, 120).estimate);
});

test("one point per minute", () => {
  assert.equal(predict(model, EXAMPLES.light, 30).history.length, 30);
});

test("bad input is refused", () => {
  assert.throws(() => predict(model, EXAMPLES.heavy, 0), RangeError);
  assert.throws(() => predict(model, EXAMPLES.heavy, 241), RangeError);
  assert.throws(() => predict(model, EXAMPLES.heavy, 2.5), RangeError);
  assert.throws(() => predict(model, { ...EXAMPLES.heavy, coolant: NaN }, 30), TypeError);
});
