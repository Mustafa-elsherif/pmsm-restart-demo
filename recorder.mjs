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
