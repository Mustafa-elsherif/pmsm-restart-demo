// Reads the form, runs the saved model and draws the estimate with its interval.
import { EXAMPLES, predict } from "./thermal.mjs";

const $ = (id) => document.getElementById(id);
const FIELDS = ["ambient", "coolant", "motor_speed", "i_d", "i_q", "u_d", "u_q"];
const NS = "http://www.w3.org/2000/svg";
let model = null;

function node(tag, attrs, text) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  return n;
}

function fill(name) {
  for (const [k, v] of Object.entries(EXAMPLES[name])) $(k).value = v;
  for (const b of document.querySelectorAll("[data-example]")) b.setAttribute("aria-pressed", String(b.dataset.example === name));
}

function read() {
  const row = {};
  const missing = [];
  for (const f of FIELDS) {
    const v = $(f).valueAsNumber;
    if (!Number.isFinite(v)) missing.push($(f).closest("label").firstChild.textContent.trim());
    row[f] = v;
  }
  if (missing.length) throw new Error("Please give a number for: " + missing.join(", ") + ".");
  return { row, minutes: Number($("minutes").value) };
}

function draw(result) {
  const svg = $("chart");
  const w = svg.clientWidth || 560, h = svg.clientHeight || 260, pad = { l: 40, r: 10, t: 10, b: 24 };
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.replaceChildren();
  const points = result.history.concat([{ minute: result.minutes_since_restart, estimate: result.estimate, low: result.low, high: result.high }]);
  const top = Math.ceil(Math.max(...points.map((p) => p.high)) / 20) * 20;
  const bottom = Math.floor(Math.min(...points.map((p) => p.low)) / 20) * 20;
  const end = result.minutes_since_restart;
  const x = (m) => pad.l + (w - pad.l - pad.r) * m / end;
  const y = (t) => pad.t + (h - pad.t - pad.b) * (1 - (t - bottom) / (top - bottom));
  const defs = node("defs", {});
  const grad = node("linearGradient", { id: "heat", x1: 0, y1: 1, x2: 0, y2: 0 });
  for (const [o, c] of [[0, "#4a9fd8"], [0.55, "#f2a03d"], [1, "#e2543b"]]) grad.append(node("stop", { offset: o, "stop-color": c }));
  defs.append(grad);
  svg.append(defs);
  for (let t = bottom; t <= top; t += 20) {
    svg.append(node("line", { class: "grid", x1: pad.l, x2: w - pad.r, y1: y(t), y2: y(t) }));
    svg.append(node("text", { x: pad.l - 6, y: y(t) + 4, "text-anchor": "end" }, String(t)));
  }
  const ticks = end <= 30 ? 5 : end <= 120 ? 30 : 60;
  for (let m = 0; m <= end; m += ticks) {
    const anchor = m === 0 ? "start" : x(m) > w - pad.r - 30 ? "end" : "middle";
    svg.append(node("text", { x: x(m), y: h - 6, "text-anchor": anchor }, m + " min"));
  }
  const upper = points.map((p) => `${x(p.minute).toFixed(1)},${y(p.high).toFixed(1)}`);
  const lower = points.slice().reverse().map((p) => `${x(p.minute).toFixed(1)},${y(p.low).toFixed(1)}`);
  svg.append(node("polygon", { class: "band", points: upper.concat(lower).join(" ") }));
  svg.append(node("polyline", { class: "line", points: points.map((p) => `${x(p.minute).toFixed(1)},${y(p.estimate).toFixed(1)}`).join(" ") }));
  svg.append(node("line", { class: "now", x1: x(end), x2: x(end), y1: pad.t, y2: h - pad.b }));
  svg.setAttribute("aria-label", `Estimate rising to ${result.estimate} °C after ${end} minutes, interval ${result.low} to ${result.high} °C`);
}

function run() {
  try {
    const { row, minutes } = read();
    const result = predict(model, row, minutes);
    $("error").hidden = true;
    $("estimate").textContent = result.estimate.toFixed(1);
    $("range").replaceChildren(
      "After ", Object.assign(document.createElement("b"), { textContent: minutes + " min" }),
      ", between ", Object.assign(document.createElement("b"), { textContent: result.low.toFixed(1) + " °C" }),
      " and ", Object.assign(document.createElement("b"), { textContent: result.high.toFixed(1) + " °C" }),
      `, a 90% interval ${(result.high - result.low).toFixed(1)} °C wide.`,
    );
    draw(result);
  } catch (e) {
    $("error").hidden = false;
    $("error").textContent = e.message;
  }
}

function explain() {
  $("taus").textContent = model.taus.slice(0, -1).join(", ") + " and " + model.taus.at(-1);
  $("start-tau").textContent = String(model.start_tau);
  $("start-range").textContent = `ambient − ${Math.abs(model.low).toFixed(1)} to ambient + ${model.high.toFixed(0)}`;
  $("margin").textContent = model.margin.toFixed(1);
}

fetch("model.json").then((r) => { if (!r.ok) throw new Error("The model could not be loaded."); return r.json(); }).then((m) => {
  model = m;
  explain();
  fill("heavy");
  for (const b of document.querySelectorAll("[data-example]")) b.addEventListener("click", () => { fill(b.dataset.example); run(); });
  $("inputs").addEventListener("input", (e) => {
    if (e.target.id === "minutes") $("minutes-out").textContent = e.target.value;
    else for (const b of document.querySelectorAll("[data-example]")) b.setAttribute("aria-pressed", "false");
    run();
  });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  new ResizeObserver(run).observe($("chart"));
  run();
}).catch((e) => { $("error").hidden = false; $("error").textContent = e.message; });
