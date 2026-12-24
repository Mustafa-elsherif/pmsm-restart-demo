// Reads a log of motor readings, in the column names of the Paderborn dataset, and averages
// it to the model's step. Nothing leaves the page.
const NEEDED = ["ambient", "coolant", "motor_speed", "i_d", "i_q", "u_d", "u_q"];

export class LogError extends Error {
  constructor(reason, detail = "") {
    super(`${reason} ${detail}`.trim());
    this.reason = reason;
    this.detail = detail;
  }
}

/**
 * `text` is a table with a header line, separated by commas, semicolons or tabs, and one row
 * every `secondsPerRow` seconds. Only the first `profile_id` is read when that column exists.
 *
 * Returns one averaged row for every model step. `measured` holds the averaged `pm` column,
 * the magnet temperature where a test bench measured it, or null.
 */
export function readLog(text, secondsPerRow, stepSeconds, longestMinutes) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new LogError("empty");
  const mark = [",", ";", "\t"].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const names = lines[0].split(mark).map((n) => n.trim().replace(/^"|"$/g, "").toLowerCase());
  const missing = NEEDED.filter((n) => !names.includes(n));
  if (missing.length) throw new LogError("columns", missing.join(", "));

  const perStep = stepSeconds / secondsPerRow;
  if (!(Number.isInteger(perStep) && perStep >= 1)) throw new LogError("rate");
  const wanted = names.includes("pm") ? [...NEEDED, "pm"] : NEEDED;
  const place = wanted.map((n) => names.indexOf(n));
  const profileAt = names.indexOf("profile_id");
  const most = (longestMinutes * 60) / stepSeconds;

  const rows = [], measured = [];
  let sums = wanted.map(() => 0), count = 0, profile = null, cut = false;
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(mark);
    if (profileAt >= 0) {
      profile ??= cells[profileAt];
      if (cells[profileAt] !== profile) { cut = true; break; }
    }
    if (rows.length === most) { cut = true; break; }
    place.forEach((at, j) => {
      const value = cells[at]?.trim() ? Number(cells[at]) : NaN;
      if (!Number.isFinite(value)) throw new LogError("value", `${wanted[j]}, ${i + 1}`);
      sums[j] += value;
    });
    if (++count === perStep) {
      const mean = sums.map((s) => s / count);
      rows.push(Object.fromEntries(NEEDED.map((n, j) => [n, mean[j]])));
      if (wanted.length > NEEDED.length) measured.push(mean[NEEDED.length]);
      sums = wanted.map(() => 0);
      count = 0;
    }
  }
  if (rows.length < 60 / stepSeconds) throw new LogError("short");
  return { rows, measured: measured.length ? measured : null, cut };
}

/** The share of steps at which a measured temperature lay inside the interval. */
export function coverage(run, measured) {
  let inside = 0;
  for (let i = 0; i < run.steps; i++) if (measured[i] >= run.low(i) && measured[i] <= run.high(i)) inside++;
  return inside / run.steps;
}

/** The run as a table, one line a minute, for a spreadsheet. */
export function writeTable(run, measured) {
  const out = [["minute", "low", "estimate", "high", ...(measured ? ["measured"] : [])].join(",")];
  for (let i = 0; i < run.steps; i += run.perMinute) {
    const line = [i / run.perMinute, run.low(i).toFixed(2), run.estimate(i).toFixed(2), run.high(i).toFixed(2)];
    if (measured) line.push(measured[i].toFixed(2));
    out.push(line.join(","));
  }
  return out.join("\n") + "\n";
}
