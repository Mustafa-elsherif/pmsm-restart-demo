// Writes examples/made-up-drive.csv: an invented drive for trying the log reader.
//
// The readings move between the page's three examples. The "pm" column is not a measurement:
// it is this model started from an arbitrary 66 °C above ambient, with a slow wander added,
// so the file shows how a log looks and proves nothing about accuracy.
import { readFileSync, writeFileSync } from "node:fs";
import { EXAMPLES, simulateLog } from "../thermal.mjs";

const model = JSON.parse(readFileSync(new URL("../model.json", import.meta.url)));
const names = ["ambient", "coolant", "motor_speed", "i_d", "i_q", "u_d", "u_q"];
const plan = [["heavy", 22], ["light", 14], ["heavy", 9], ["stopped", 12], ["light", 25], ["heavy", 18], ["stopped", 20]];
const wander = (i, a, b) => Math.sin(i / a) * 0.6 + Math.sin(i / b + 1) * 0.4;

const target = plan.flatMap(([kind, minutes]) => Array(minutes * 6).fill(EXAMPLES[kind]));
const now = { ...target[0] };
const rows = target.map((goal, i) => {
  for (const n of names) now[n] += (goal[n] - now[n]) * (n === "ambient" || n === "coolant" ? 0.05 : 0.45);
  return Object.fromEntries(names.map((n) => [n, Number((now[n] * (1 + (n === "motor_speed" || n.startsWith("i_") ? 0.03 : 0.004) * wander(i, 4, 11))).toFixed(2))]));
});
const run = simulateLog(model, rows);
const lines = rows.map((r, i) => [...names.map((n) => r[n]), (run.at(i, 66) + 1.4 * wander(i, 60, 23)).toFixed(2)].join(","));
writeFileSync(new URL("../examples/made-up-drive.csv", import.meta.url), [[...names, "pm"].join(","), ...lines].join("\n") + "\n");
