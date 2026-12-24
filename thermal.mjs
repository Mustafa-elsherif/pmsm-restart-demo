// The saved thermal model of the CET351 project, as a plain function the page and the tests share.
// It mirrors src/thermal.py of the course repository step for step.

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

/** Readings from profile 17 of the dataset, used as examples on the page. */
export const EXAMPLES = {
  heavy: { ambient: 24.1, coolant: 19.1, motor_speed: 5000, i_d: -138.4, i_q: 53.4, u_d: -96.4, u_q: 87.2 },
  light: { ambient: 24.7, coolant: 18.8, motor_speed: 5000, i_d: -97.3, i_q: 0.8, u_d: -6.3, u_q: 130.8 },
  stopped: { ambient: 24.0, coolant: 19.0, motor_speed: 0, i_d: 0, i_q: 0, u_d: 0, u_q: 0 },
};
