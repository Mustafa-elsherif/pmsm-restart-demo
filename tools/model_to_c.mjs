// Writes embedded/model.h from model.json, so the controller and the page share one model.
//   node tools/model_to_c.mjs          rewrite the header
//   node tools/model_to_c.mjs --check  fail if the header is out of date
import { readFileSync, writeFileSync } from "node:fs";

const at = (p) => new URL(p, import.meta.url);
const model = JSON.parse(readFileSync(at("../model.json")));
const width = model.inputs.length + 1;
const f = (v) => Math.fround(v).toPrecision(9).replace(/(\.\d*?)0+(e|$)/, "$1$2").replace(/\.(e|$)/, ".0$1") + "f";
const keep = (tau) => Math.exp(-model.step_seconds / (tau * 60));

const rows = model.taus.map((tau, i) => {
  const part = model.coef.slice(i * width, (i + 1) * width).map(f);
  return `    { /* ${tau} min */\n      ${part.slice(0, 7).join(", ")},\n      ${part.slice(7).join(", ")} },`;
});
const header = `/* Generated from model.json by tools/model_to_c.mjs. Do not edit. */
#ifndef RR_MODEL_H
#define RR_MODEL_H

#define RR_STEP_SECONDS ${model.step_seconds}
#define RR_PATHS ${model.taus.length}
#define RR_INPUTS ${width} /* ${model.inputs.join(", ")}, 1 */

/* What each thermal path keeps from one step to the next. */
static const float RR_KEEP[RR_PATHS] = { ${model.taus.map((t) => f(keep(t))).join(", ")} };

/* What is left of the unknown start after one step (${model.start_tau} min). */
#define RR_FADE ${f(keep(model.start_tau))}

/* The starts considered, in degrees above ambient, and the calibration margin. */
#define RR_LOW ${f(model.low)}
#define RR_HIGH ${f(model.high)}
#define RR_MARGIN ${f(model.margin)}

static const float RR_COEF[RR_PATHS][RR_INPUTS] = {
${rows.join("\n")}
};

#endif
`;

const file = at("../embedded/model.h");
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== header) {
    console.error("embedded/model.h does not match model.json; run node tools/model_to_c.mjs");
    process.exit(1);
  }
} else writeFileSync(file, header);
