import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXAMPLES, narrowAt, predict, simulate, underFrom } from "../thermal.mjs";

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

test("a programme of one block is the original model", () => {
  for (const [name, row] of Object.entries(EXAMPLES)) {
    const run = simulate(model, [{ row, minutes: 45 }]);
    const { history } = predict(model, row, 45);
    const r = (v) => Math.round(v * 10) / 10;
    history.forEach((h, m) => {
      const i = m * run.perMinute;
      assert.deepEqual([r(run.low(i)), r(run.estimate(i)), r(run.high(i))], [h.low, h.estimate, h.high], `${name} ${m}`);
    });
  }
});

test("cutting a block in two changes nothing", () => {
  const whole = simulate(model, [{ row: EXAMPLES.heavy, minutes: 40 }]);
  const halves = simulate(model, [{ row: EXAMPLES.heavy, minutes: 15 }, { row: EXAMPLES.heavy, minutes: 25 }]);
  for (let i = 0; i < whole.steps; i++) assert.ok(Math.abs(whole.high(i) - halves.high(i)) < 1e-9);
});

test("a motor that is stopped after heavy load cools", () => {
  const run = simulate(model, [{ row: EXAMPLES.heavy, minutes: 60 }, { row: EXAMPLES.stopped, minutes: 90 }]);
  assert.ok(run.estimate(run.steps - 1) < run.estimate(60 * run.perMinute) - 15);
});

test("every possible start stays inside the interval", () => {
  const run = simulate(model, [{ row: EXAMPLES.light, minutes: 90 }]);
  for (let offset = model.low; offset <= model.high; offset += 8) {
    for (let i = 0; i < run.steps; i += 30) {
      assert.ok(run.at(i, offset) >= run.low(i) && run.at(i, offset) <= run.high(i));
    }
  }
});

test("the two questions agree with the interval they come from", () => {
  const run = simulate(model, [{ row: EXAMPLES.stopped, minutes: 120 }]);
  const narrow = narrowAt(run, 20) * run.perMinute;
  assert.ok(run.high(narrow) - run.low(narrow) <= 20);
  assert.ok(run.high(narrow - 1) - run.low(narrow - 1) > 20);
  const cool = underFrom(run, 70) * run.perMinute;
  assert.ok(run.high(cool) < 70 && run.high(cool - 1) >= 70);
  assert.equal(narrowAt(run, 2 * model.margin - 0.1), null);
  assert.equal(underFrom(run, 10), null);
});

test("an impossible programme is refused", () => {
  assert.throws(() => simulate(model, []), RangeError);
  assert.throws(() => simulate(model, [{ row: EXAMPLES.heavy, minutes: 241 }]), RangeError);
  assert.throws(() => simulate(model, [{ row: { ...EXAMPLES.heavy, u_q: undefined }, minutes: 5 }]), TypeError);
});
