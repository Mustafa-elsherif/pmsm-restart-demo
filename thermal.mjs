// The thermal model as plain functions that the page and the tests share.

/** Features the model reads, computed from one row of motor readings. */
export function features(row) {
  const i_s = Math.hypot(row.i_d, row.i_q);
  const u_s = Math.hypot(row.u_d, row.u_q);
  const spd = row.motor_speed / 1000;
  const i_s2 = (i_s * i_s) / 1e4;
  return { ...row, i_s, u_s, i_s2, spd, spd2: spd * spd, spd_is2: spd * i_s2 };
}

/**
 * Rotor temperature after `minutes` of constant readings since the monitor restarted.
 *
 * The forced response is three first-order low-pass filters (time constants in model.taus,
 * in minutes) over the features, mixed by model.coef. The rotor's temperature before the
 * restart is unknown: its share of the answer decays with model.start_tau, and the interval
 * covers every start between ambient + model.low and ambient + model.high, widened by
 * model.margin, the calibration margin of the 90% interval.
 */
export function predict(model, row, minutes) {
  if (!(Number.isInteger(minutes) && minutes >= 1 && minutes <= 240)) {
    throw new RangeError("minutes must be a whole number from 1 to 240");
  }
  const values = features(row);
  const x = model.inputs.map((name) => {
    const v = values[name];
    if (!Number.isFinite(v)) throw new TypeError("missing or invalid reading: " + name);
    return v;
  }).concat([1]);
  const n = minutes * (60 / model.step_seconds);
  const perMinute = 60 / model.step_seconds;
  const a0 = Math.exp(-model.step_seconds / (model.start_tau * 60));
  const base = new Float64Array(n);
  model.taus.forEach((tau, t) => {
    const a = Math.exp(-model.step_seconds / (tau * 60));
    const s = new Float64Array(x.length);
    for (let k = 0; k < n; k++) {
      let sum = 0;
      for (let j = 0; j < x.length; j++) sum += s[j] * model.coef[t * x.length + j];
      base[k] += sum;
      for (let j = 0; j < x.length; j++) s[j] = a * s[j] + (1 - a) * x[j];
    }
  });
  const history = [];
  let last = null;
  for (let k = 0; k < n; k++) {
    const d = Math.pow(a0, k);
    const low = d * (row.ambient + model.low) + base[k] - model.margin;
    const high = d * (row.ambient + model.high) + base[k] + model.margin;
    last = { minute: k / perMinute, estimate: (low + high) / 2, low, high };
    if (k % perMinute === 0) history.push(last);
  }
  const r = (v) => Math.round(v * 10) / 10;
  const round = (h) => ({ minute: h.minute, estimate: r(h.estimate), low: r(h.low), high: r(h.high) });
  return { minutes_since_restart: minutes, ...round(last), history: history.map(round) };
}

/** The recorder and the model hold four hours. */
export const LONGEST = 240;

/** The model's input vector for one row of readings, with the constant term last. */
function inputs(model, row) {
  const values = features(row);
  return model.inputs.map((name) => {
    const v = values[name];
    if (!Number.isFinite(v)) throw new TypeError("missing or invalid reading: " + name);
    return v;
  }).concat([1]);
}

/**
 * The same model over a programme of blocks, each with its own readings and length.
 *
 * Returns one value per model step from the restart on: `forced` is what the readings since
 * then explain, `fade` is the share of the unknown start that is left. A rotor that was
 * `offset` degrees above ambient at the restart is now at fade * (ambient + offset) + forced.
 */
export function simulate(model, blocks) {
  if (!blocks.length) throw new RangeError("the programme needs at least one block");
  const total = blocks.reduce((sum, b) => sum + b.minutes, 0);
  if (!(blocks.every((b) => Number.isInteger(b.minutes) && b.minutes >= 1) && total <= LONGEST)) {
    throw new RangeError("blocks must be whole minutes and at most 240 in all");
  }
  const perMinute = 60 / model.step_seconds;
  return follow(model, blocks.map((b) => ({ row: b.row, steps: b.minutes * perMinute })));
}

/** The model over a log with one row of readings for every model step. */
export function simulateLog(model, rows) {
  if (!rows.length) throw new RangeError("the log needs at least one step");
  if (rows.length > (LONGEST * 60) / model.step_seconds) throw new RangeError("the log is longer than 240 minutes");
  return follow(model, rows.map((row) => ({ row, steps: 1 })));
}

function follow(model, parts) {
  const perMinute = 60 / model.step_seconds;
  const n = parts.reduce((sum, p) => sum + p.steps, 0);
  const ambient = parts[0].row.ambient;
  const width = model.inputs.length + 1;
  const keep = model.taus.map((tau) => Math.exp(-model.step_seconds / (tau * 60)));
  const fadeStep = Math.exp(-model.step_seconds / (model.start_tau * 60));
  const state = new Float64Array(width * keep.length);
  const forced = new Float64Array(n);
  const fade = new Float64Array(n);
  let k = 0;
  for (const part of parts) {
    const x = inputs(model, part.row);
    for (const end = k + part.steps; k < end; k++) {
      fade[k] = Math.pow(fadeStep, k);
      let sum = 0;
      for (let i = 0; i < state.length; i++) {
        sum += state[i] * model.coef[i];
        const a = keep[Math.floor(i / width)];
        state[i] = a * state[i] + (1 - a) * x[i % width];
      }
      forced[k] = sum;
    }
  }
  const at = (i, offset) => fade[i] * (ambient + offset) + forced[i];
  return {
    steps: n,
    perMinute,
    minutes: n / perMinute,
    ambient,
    forced,
    fade,
    at,
    low: (i) => at(i, model.low) - model.margin,
    high: (i) => at(i, model.high) + model.margin,
    estimate: (i) => at(i, (model.low + model.high) / 2),
  };
}

/** First minute at which the interval is no wider than `width` °C, or null. */
export function narrowAt(run, width) {
  for (let i = 0; i < run.steps; i++) if (run.high(i) - run.low(i) <= width) return i / run.perMinute;
  return null;
}

/** The minute from which even the hottest start stays under `limit` °C to the end, or null. */
export function underFrom(run, limit) {
  let i = run.steps;
  while (i > 0 && run.high(i - 1) < limit) i--;
  return i === run.steps ? null : i / run.perMinute;
}

/** Readings from profile 17 of the dataset, used as examples on the page. */
export const EXAMPLES = {
  heavy: { ambient: 24.1, coolant: 19.1, motor_speed: 5000, i_d: -138.4, i_q: 53.4, u_d: -96.4, u_q: 87.2 },
  light: { ambient: 24.7, coolant: 18.8, motor_speed: 5000, i_d: -97.3, i_q: 0.8, u_d: -6.3, u_q: 130.8 },
  stopped: { ambient: 24.0, coolant: 19.0, motor_speed: 0, i_d: 0, i_q: 0, u_d: 0, u_q: 0 },
};
