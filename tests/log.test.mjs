import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { coverage, readLog, writeTable } from "../log.mjs";
import { EXAMPLES, simulate, simulateLog } from "../thermal.mjs";

const model = JSON.parse(readFileSync(new URL("../model.json", import.meta.url)));
const NAMES = ["u_q", "coolant", "u_d", "motor_speed", "i_d", "i_q", "ambient"];
const table = (row, lines, extra = () => "", head = "") =>
  [NAMES.join(",") + head, ...Array.from({ length: lines }, (_, i) => NAMES.map((n) => row[n]).join(",") + extra(i))].join("\n");
const read = (text, seconds = 0.5) => readLog(text, seconds, model.step_seconds, 240);

test("a constant log gives the same run as a block", () => {
  // Two rows a second for ten minutes, the rate of the dataset.
  const { rows, measured, cut } = read(table(EXAMPLES.heavy, 1200));
  assert.equal(rows.length, 60);
  assert.equal(measured, null);
  assert.equal(cut, false);
  const a = simulateLog(model, rows), b = simulate(model, [{ row: EXAMPLES.heavy, minutes: 10 }]);
  for (let i = 0; i < a.steps; i++) assert.ok(Math.abs(a.high(i) - b.high(i)) < 1e-9);
});

test("rows are averaged over each step", () => {
  const text = "ambient;coolant;motor_speed;i_d;i_q;u_d;u_q\n" + Array.from({ length: 12 }, (_, i) => `20;18;${i % 2 ? 2000 : 0};0;0;0;0`).join("\n");
  const { rows } = read(text, 5);
  assert.equal(rows.length, 6);
  assert.equal(rows[0].motor_speed, 1000);
});

test("only the first profile is read, and the page is told", () => {
  const text = table(EXAMPLES.light, 40, (i) => (i < 30 ? ",17" : ",18"), ",profile_id");
  const { rows, cut } = read(text, 5);
  assert.equal(rows.length, 15);
  assert.equal(cut, true);
});

test("a measured rotor is kept apart and compared with the interval", () => {
  const { rows, measured } = read(table(EXAMPLES.stopped, 60, (i) => `,${i < 30 ? 40 : 400}`, ",pm"), 10);
  assert.equal(measured.length, 60);
  assert.ok(!("pm" in rows[0]));
  assert.equal(coverage(simulateLog(model, rows), measured), 0.5);
});

test("a log that cannot be read says why", () => {
  const reason = (text, seconds) => { try { read(text, seconds); } catch (e) { return [e.reason, e.detail]; } return null; };
  assert.deepEqual(reason("ambient,coolant\n1,2"), ["columns", "motor_speed, i_d, i_q, u_d, u_q"]);
  assert.deepEqual(reason(""), ["empty", ""]);
  assert.deepEqual(reason(table(EXAMPLES.heavy, 5)), ["short", ""]);
  assert.deepEqual(reason(table(EXAMPLES.heavy, 50), 3), ["rate", ""]);
  assert.deepEqual(reason(table({ ...EXAMPLES.heavy, i_q: "" }, 50)), ["value", "i_q, 2"]);
});

test("four hours is the most the recorder takes", () => {
  const { rows, cut } = read(table(EXAMPLES.light, 1500), 10);
  assert.equal(rows.length, 1440);
  assert.equal(cut, true);
  assert.throws(() => simulateLog(model, [...rows, rows[0]]), RangeError);
});

test("the table has one line a minute", () => {
  const run = simulate(model, [{ row: EXAMPLES.heavy, minutes: 30 }]);
  const lines = writeTable(run, null).trim().split("\n");
  assert.equal(lines.length, 31);
  assert.equal(lines[0], "minute,low,estimate,high");
  assert.match(lines[30], /^29,/);
});
