// Holds the programme of loads, runs the model and keeps the page in step with the pen.
import { COPY } from "./copy.mjs";
import { coverage, readLog, writeTable } from "./log.mjs";
import { drawRecorder } from "./recorder.mjs";
import { drawMotor, heat } from "./rotor.mjs";
import { EXAMPLES, LONGEST, narrowAt, simulate, simulateLog, underFrom } from "./thermal.mjs";

const $ = (id) => document.getElementById(id);
const FIELDS = { ambient: "°C", coolant: "°C", motor_speed: "rpm", i_d: "A", i_q: "A", u_d: "V", u_q: "V" };
const KINDS = ["heavy", "light", "stopped", "own"];
const CODE = { heavy: "h", light: "l", stopped: "s" };

let model = null;
let lang = "en";
let blocks = [
  { kind: "heavy", minutes: 40, row: { ...EXAMPLES.heavy } },
  { kind: "stopped", minutes: 25, row: { ...EXAMPLES.stopped } },
  { kind: "light", minutes: 45, row: { ...EXAMPLES.light } },
];
let selected = 0;
let run = null;
let scale = null;
/** A log read from a file: its name, averaged rows and measured rotor, or null. */
let log = null;
/** Minutes since the restart under the pen; null keeps the pen at the end. */
let pen = null;

const t = () => COPY[lang];
const total = () => blocks.reduce((sum, b) => sum + b.minutes, 0);
const deg = (v) => (Math.round(v * 10) / 10).toFixed(1);
const minute = (v) => String(Math.round(v));

// ---- links -------------------------------------------------------------------------------

/** "h40.s25.l45", or a block of own readings as "o30_24.1_19.1_5000_-138_53_-96_87". */
function encode() {
  return blocks.map((b) => (CODE[b.kind] ?? "o") + b.minutes + (b.kind === "own" ? "_" + Object.keys(FIELDS).map((f) => b.row[f]).join("_") : "")).join("~");
}

function decode(text) {
  const kinds = Object.fromEntries(Object.entries(CODE).map(([k, c]) => [c, k]));
  const out = [];
  for (const part of text.split("~").slice(0, 12)) {
    const [head, ...values] = part.split("_");
    const minutes = Number(head.slice(1));
    if (!Number.isInteger(minutes) || minutes < 1) return null;
    const kind = kinds[head[0]];
    if (kind) out.push({ kind, minutes, row: { ...EXAMPLES[kind] } });
    else if (head[0] === "o" && values.length === 7 && values.every((v) => v !== "" && Number.isFinite(Number(v)))) {
      out.push({ kind: "own", minutes, row: Object.fromEntries(Object.keys(FIELDS).map((f, i) => [f, Number(values[i])])) });
    } else return null;
  }
  return out.length && out.reduce((s, b) => s + b.minutes, 0) <= LONGEST ? out : null;
}

// ---- drawing -----------------------------------------------------------------------------

function say(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

function recompute() {
  if (log) {
    run = simulateLog(model, log.rows);
    $("error").hidden = true;
    show();
    return;
  }
  const bad = blocks.findIndex((b) => Object.keys(FIELDS).some((f) => !Number.isFinite(b.row[f])));
  $("error").hidden = bad < 0;
  if (bad >= 0) {
    const names = Object.keys(FIELDS).filter((f) => !Number.isFinite(blocks[bad].row[f])).map((f) => t()[f]);
    say("error", t().missing(names.join(lang === "ar" ? "، " : ", ")));
    return;
  }
  run = simulate(model, blocks);
  show();
}

function show() {
  if (!run) return;
  const at = pen === null ? run.minutes : Math.min(pen, run.minutes);
  const index = Math.min(run.steps - 1, Math.round(at * run.perMinute));
  const limit = Number($("limit").value), width = Number($("trust").value);
  scale = drawRecorder($("chart"), run, { limit, index, model, copy: t(), measured: log?.measured, measuredName: log?.invented ? t().invented : t().measured });

  const low = deg(run.low(index)), high = deg(run.high(index)), middle = deg(run.estimate(index));
  say("range", t().between(low, high));
  say("at", t().at(minute(at)));
  say("estimate", `${middle} ${t().deg}`);
  say("rotor-value", `${Math.round(run.estimate(index))}°`);
  document.documentElement.style.setProperty("--rotor", heat(run.estimate(index)));
  $("minute").max = run.minutes;
  $("minute").value = at;
  say("minute-out", minute(at));
  $("chart").setAttribute("aria-label", `${t().chart}. ${t().between(low, high)} ${t().at(minute(at))}.`);

  // The slider and the blocks line up with the paper above them.
  const lane = $("form").style;
  lane.setProperty("--from", scale.x(0) + "px");
  lane.setProperty("--to", $("chart").clientWidth - scale.x(run.minutes) + "px");

  say("limit-out", `${limit} ${t().deg}`);
  say("trust-out", `${width} ${t().deg}`);
  const narrow = narrowAt(run, width), safe = underFrom(run, limit);
  say("trust-answer", narrow === null ? t().trustNever(width, run.minutes) : t().trustAt(width, minute(Math.ceil(narrow))));
  say("safe-answer", safe === null ? t().safeNever(limit, run.minutes) : t().safeAt(limit, minute(Math.ceil(safe))));
}

/** With a log on the recorder the blocks give way to one button that brings them back. */
function logBlock() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "block from-log";
  button.append(
    Object.assign(document.createElement("b"), { textContent: log.name }),
    Object.assign(document.createElement("span"), { textContent: t().logBack, dir: t().dir }),
  );
  button.addEventListener("click", () => { log = null; pen = null; sayLog(); programme(); editor(); changed(); });
  return button;
}

function sayLog(error) {
  const c = t();
  $("log-says").classList.toggle("bad", Boolean(error));
  if (error) return say("log-says", c.logErrors[error.reason]?.(error.detail) ?? String(error.message));
  if (!log) return say("log-says", "");
  const parts = [c.logRead(log.name, minute(log.rows.length * model.step_seconds / 60))];
  if (log.invented) parts.push(c.logInvented);
  else if (log.measured) parts.push(c.logInside(Math.round(100 * coverage(run, log.measured))));
  if (log.cut) parts.push(c.logCut);
  say("log-says", parts.join(" "));
}

function useLog(name, text, invented = false) {
  try {
    log = { name, invented, ...readLog(text, Number($("rate").value), model.step_seconds, LONGEST) };
  } catch (error) {
    if (!error.reason) throw error;
    sayLog(error);
    return;
  }
  pen = null;
  recompute();
  sayLog();
  programme();
  editor();
  document.querySelector(".recorder").scrollIntoView({ block: "start" });
}

function programme() {
  const list = $("blocks");
  if (log) return list.replaceChildren(logBlock());
  list.replaceChildren(...blocks.map((b, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "block " + b.kind;
    button.style.flexGrow = b.minutes;
    button.setAttribute("aria-pressed", String(i === selected));
    const name = Object.assign(document.createElement("b"), { textContent: t()[b.kind] });
    const time = Object.assign(document.createElement("span"), { textContent: `${b.minutes} ${t().min}`, dir: t().dir });
    button.append(name, time);
    button.addEventListener("click", () => { selected = i; programme(); editor(); });
    return button;
  }));
  $("add").disabled = total() >= LONGEST - 4;
  $("add").title = $("add").disabled ? t().full : "";
}

function editor() {
  const b = blocks[selected];
  for (const k of KINDS) $("kind-" + k).setAttribute("aria-pressed", String(b.kind === k));
  for (const f of Object.keys(FIELDS)) $(f).value = Number.isFinite(b.row[f]) ? b.row[f] : "";
  const room = LONGEST - total() + b.minutes;
  $("length").max = room;
  $("length").value = b.minutes;
  say("length-out", String(b.minutes));
  $("remove").disabled = blocks.length === 1;
  for (const n of document.querySelectorAll(".kinds button, #length, fieldset, #edit button")) n.disabled = Boolean(log) || (n.id === "remove" && blocks.length === 1) || (n.id === "add" && total() >= LONGEST - 4);
}

function changed() {
  history.replaceState(null, "", "#" + lang + "/" + encode());
  recompute();
}

// ---- language ----------------------------------------------------------------------------

function speak(next) {
  lang = next;
  const c = t();
  document.documentElement.lang = lang;
  document.documentElement.dir = c.dir;
  document.title = c.title;
  for (const n of document.querySelectorAll("[data-t]")) n.textContent = c[n.dataset.t];
  $("language").textContent = c.other;
  $("language").lang = lang === "en" ? "ar" : "en";
  $("motor").setAttribute("aria-label", c.drawing);
  $("photo").alt = c.photoMotor;
  $("limits").replaceChildren(...c.limits.map((text) => Object.assign(document.createElement("li"), { textContent: text })));
  if (!model) return;
  const list = model.taus.map(String);
  say("how-1", c.how1(lang === "ar" ? list.join(" و") : list.slice(0, -1).join(", ") + " and " + list.at(-1)));
  say("how-2", c.how2(model.start_tau, deg(-model.low), Math.round(model.high)) + " " + c.halves(Math.round(model.start_tau * Math.LN2)));
  say("how-3", c.how3(deg(model.margin)));
  programme();
  editor();
  recompute();
  sayLog();
}

// ---- controls ----------------------------------------------------------------------------

function wire() {
  for (const k of KINDS) {
    $("kind-" + k).addEventListener("click", () => {
      const b = blocks[selected];
      b.kind = k;
      if (k !== "own") b.row = { ...EXAMPLES[k] };
      programme(); editor(); changed();
    });
  }
  for (const f of Object.keys(FIELDS)) {
    $(f).addEventListener("input", (e) => {
      const b = blocks[selected];
      b.row[f] = e.target.valueAsNumber;
      b.kind = "own";
      for (const k of KINDS) $("kind-" + k).setAttribute("aria-pressed", String(k === "own"));
      programme(); changed();
    });
  }
  $("length").addEventListener("input", (e) => {
    blocks[selected].minutes = Number(e.target.value);
    say("length-out", e.target.value);
    programme(); changed();
  });
  $("add").addEventListener("click", () => {
    const kind = blocks.at(-1).kind === "stopped" ? "heavy" : "stopped";
    blocks.push({ kind, minutes: Math.min(20, LONGEST - total()), row: { ...EXAMPLES[kind] } });
    selected = blocks.length - 1;
    pen = null;
    programme(); editor(); changed();
  });
  $("remove").addEventListener("click", () => {
    blocks.splice(selected, 1);
    selected = Math.min(selected, blocks.length - 1);
    programme(); editor(); changed();
    document.querySelector(".block[aria-pressed=true]").focus();
  });
  $("minute").addEventListener("input", (e) => {
    pen = e.target.valueAsNumber >= run.minutes ? null : e.target.valueAsNumber;
    show();
  });
  for (const id of ["limit", "trust"]) $(id).addEventListener("input", show);

  const chart = $("chart");
  const follow = (e) => {
    const m = scale.minute(e.clientX - chart.getBoundingClientRect().left);
    pen = m >= run.minutes ? null : m;
    show();
  };
  chart.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    if (e.pointerType !== "touch") chart.setPointerCapture(e.pointerId);
    follow(e);
  });
  chart.addEventListener("pointermove", (e) => { if (e.buttons & 1 && e.pointerType !== "touch") follow(e); });

  $("language").addEventListener("click", () => { speak(lang === "en" ? "ar" : "en"); changed(); });
  $("share").addEventListener("click", async () => {
    changed();
    try {
      await navigator.clipboard.writeText(location.href);
      say("share", t().shared);
      setTimeout(() => say("share", t().share), 1800);
    } catch { /* The address bar already holds the link. */ }
  });
  $("log").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) useLog(file.name, await file.text());
  });
  $("sample").addEventListener("click", async () => {
    const answer = await fetch("examples/made-up-drive.csv");
    if (!answer.ok) return;
    $("rate").value = 10;
    useLog("made-up-drive.csv", await answer.text(), true);
  });
  $("save").addEventListener("click", () => {
    const file = new Blob([writeTable(run, log?.measured)], { type: "text/csv" });
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: "rotor-temperature.csv" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  $("form").addEventListener("submit", (e) => e.preventDefault());
  new ResizeObserver(show).observe(chart);
}

function fromAddress() {
  const [first, second] = location.hash.slice(1).split("/");
  const saved = decode(second ?? "");
  if (saved) blocks = saved;
  if (first === "ar" || first === "en") return first;
  return navigator.language.startsWith("ar") ? "ar" : "en";
}

drawMotor($("motor"));
speak(fromAddress());
fetch("model.json")
  .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
  .then((m) => { model = m; wire(); speak(lang); })
  .catch(() => { $("error").hidden = false; say("error", t().loadFailed); });
