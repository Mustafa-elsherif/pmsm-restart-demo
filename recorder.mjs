// Draws the run on chart-recorder paper: possible starts, the interval and the pen.
const NS = "http://www.w3.org/2000/svg";

export function node(tag, attrs = {}, text) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  return n;
}

const round = (v) => v.toFixed(1);
const STARTS = 7;

/** The scales of one drawing, so a pointer can be turned back into a minute. */
export function layout(width, height, run, limit) {
  const narrow = width < 640;
  const pad = { l: narrow ? 40 : 64, r: narrow ? 14 : 40, t: 26, b: 34 };
  // The strip of paper from before the restart, on which nothing was recorded.
  const blank = Math.min(130, width * 0.09);
  let hottest = limit;
  for (let i = 0; i < run.steps; i += run.perMinute) hottest = Math.max(hottest, run.high(i));
  const top = Math.ceil((hottest + 6) / 20) * 20;
  let coldest = Infinity;
  for (let i = 0; i < run.steps; i += run.perMinute) coldest = Math.min(coldest, run.low(i));
  const bottom = Math.floor(coldest / 20) * 20;
  const x0 = pad.l + blank;
  const last = run.minutes;
  return {
    width, height, pad, top, bottom, x0, narrow,
    x: (m) => x0 + ((width - pad.r - x0) * m) / last,
    y: (t) => pad.t + (height - pad.t - pad.b) * (1 - (t - bottom) / (top - bottom)),
    minute: (px) => Math.min(last, Math.max(0, ((px - x0) * last) / (width - pad.r - x0))),
  };
}

function grid(svg, s, run, copy) {
  const g = node("g", { class: "paper" });
  const every = run.minutes <= 40 ? 5 : run.minutes <= 90 ? 10 : run.minutes <= 150 ? 20 : 30;
  const fine = every / 5;
  const left = s.pad.l, right = s.width, high = 0, low = s.height;
  let minor = "", major = "";
  for (let t = s.bottom; t <= s.top; t += 4) {
    const line = `M${left} ${round(s.y(t))}H${right}`;
    if (t % 20 === 0) major += line;
    else minor += line;
  }
  const back = Math.floor((left - s.x0) / (s.x(fine) - s.x0)) * fine;
  for (let m = Math.ceil(back / fine) * fine; s.x(m) <= right; m += fine) {
    if (s.x(m) < left) continue;
    const line = `M${round(s.x(m))} ${high}V${low}`;
    if (m % every === 0) major += line;
    else minor += line;
  }
  g.append(node("path", { class: "minor", d: minor }), node("path", { class: "major", d: major }));
  for (let t = s.bottom; t <= s.top; t += 20) {
    g.append(node("text", { x: left - 8, y: s.y(t) + 5, "text-anchor": "end" }, `${t}°`));
  }
  for (let m = 0; m <= run.minutes; m += every) {
    const x = s.x(m);
    g.append(node("text", { x, y: s.height - 10, "text-anchor": x > s.width - 40 ? "end" : "middle" }, String(m)));
  }
  g.append(node("text", { x: left - 8, y: s.height - 10, "text-anchor": "end", class: "unit" }, copy.min));
  return g;
}

/** Redraws the recorder. `index` is the model step the pen stands on. */
export function drawRecorder(svg, run, { limit, index, model, copy, measured, measuredName }) {
  const width = svg.clientWidth || 900, height = svg.clientHeight || 440;
  const s = layout(width, height, run, limit);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.replaceChildren();
  svg.append(grid(svg, s, run, copy));

  // One point a minute is finer than a pixel on any programme the recorder holds.
  const at = [];
  for (let i = 0; i < run.steps; i += run.perMinute / 2) at.push(i);
  at.push(run.steps - 1);
  const x = (i) => s.x(i / run.perMinute);
  const trace = (f) => at.map((i, k) => `${k ? "L" : "M"}${round(x(i))} ${round(s.y(f(i)))}`).join("");
  const back = at.slice().reverse().map((i) => `L${round(x(i))} ${round(s.y(run.low(i)))}`).join("");

  svg.append(node("rect", { class: "off", x: s.pad.l, y: 0, width: s.x0 - s.pad.l, height }));
  svg.append(node("path", { class: "band", d: `${trace(run.high)}${back}Z` }));
  for (let k = 0; k < STARTS; k++) {
    const offset = model.low + ((model.high - model.low) * k) / (STARTS - 1);
    svg.append(node("path", { class: "start", d: trace((i) => run.at(i, offset)) }));
  }
  svg.append(node("line", { class: "limit", x1: s.pad.l, x2: width, y1: s.y(limit), y2: s.y(limit) }));
  svg.append(node("text", { class: "limit-name", x: width - s.pad.r, y: s.y(limit) - 8, "text-anchor": copy.dir === "rtl" ? "start" : "end", direction: copy.dir }, `${copy.limit} ${limit} ${copy.deg}`));
  svg.append(node("line", { class: "restart", x1: s.x0, x2: s.x0, y1: 0, y2: height }));
  const cx = (s.pad.l + s.x0) / 2, cy = height / 2 - 6;
  const off = node("text", { class: "off-name", "text-anchor": "middle", transform: `translate(${round(cx + 5)} ${cy}) rotate(-90)` }, copy.off);
  svg.append(off);
  if (!s.narrow) {
    svg.append(node("text", { class: "start-name", x: s.x0 + 14, y: s.y(run.at(0, model.high)) - 10 }, copy.hottest));
    svg.append(node("text", { class: "start-name", x: s.x0 + 14, y: s.y(run.at(0, model.low)) + 24 }, copy.coldest));
  }
  svg.append(node("path", { class: "pen-line", d: trace(run.estimate) }));

  if (measured) {
    svg.append(node("path", { class: "measured", d: trace((i) => measured[Math.round(i)]) }));
    const i = Math.round(run.steps * 0.62);
    svg.append(node("text", { class: "measured-name", x: x(i), y: s.y(measured[i]) - 14 }, measuredName));
  }

  const px = x(index), py = s.y(run.estimate(index));
  const pen = node("g", { class: "pen" });
  pen.append(node("line", { x1: px, x2: px, y1: 0, y2: height }));
  pen.append(node("path", { class: "reach", d: `M${round(px)} ${round(s.y(run.high(index)))}V${round(s.y(run.low(index)))}` }));
  for (const edge of [run.high(index), run.low(index)]) {
    pen.append(node("path", { class: "reach", d: `M${round(px - 7)} ${round(s.y(edge))}h14` }));
  }
  pen.append(node("circle", { cx: px, cy: py, r: 7 }));
  svg.append(pen);
  return s;
}
