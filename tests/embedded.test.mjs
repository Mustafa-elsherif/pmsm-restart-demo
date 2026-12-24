import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXAMPLES, simulate } from "../thermal.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const model = JSON.parse(readFileSync(join(root, "model.json")));
const program = join(mkdtempSync(join(tmpdir(), "rotor-")), "example");
const cc = process.env.CC ?? "cc";

test("the header is the model the page uses", () => {
  execFileSync(process.execPath, ["tools/model_to_c.mjs", "--check"], { cwd: root });
});

test("the C code compiles without a warning", () => {
  execFileSync(cc, ["-std=c99", "-O2", "-Wall", "-Wextra", "-Wconversion", "-Werror", "-o", program,
    "embedded/example.c", "embedded/rotor_restart.c", "-lm"], { cwd: root });
});

test("single precision on the controller gives the page's answer", () => {
  const blocks = [
    { row: EXAMPLES.heavy, minutes: 60 },
    { row: EXAMPLES.stopped, minutes: 35 },
    { row: EXAMPLES.light, minutes: 90 },
    { row: EXAMPLES.heavy, minutes: 55 },
  ];
  const run = simulate(model, blocks);
  const line = (r) => [r.ambient, r.coolant, r.motor_speed, r.i_d, r.i_q, r.u_d, r.u_q].join(" ");
  const feed = blocks.flatMap((b) => Array(b.minutes * run.perMinute).fill(line(b.row))).join("\n");
  // The C code takes the ambient of the first reading, as the page does.
  const out = execFileSync(program, { input: feed, encoding: "utf8" }).trim().split("\n");
  assert.equal(out.length, run.steps);
  let worst = 0;
  out.forEach((text, i) => {
    const [low, estimate, high] = text.split(" ").map(Number);
    worst = Math.max(worst, Math.abs(low - run.low(i)), Math.abs(estimate - run.estimate(i)), Math.abs(high - run.high(i)));
  });
  assert.ok(worst < 0.01, `worst difference ${worst} °C`);
  console.log(`# worst difference over four hours: ${worst.toFixed(5)} °C`);
});

test("a broken sensor is refused", () => {
  assert.throws(() => execFileSync(program, { input: "24 19 5000 nan 53 -96 87\n", stdio: ["pipe", "pipe", "ignore"] }));
});
