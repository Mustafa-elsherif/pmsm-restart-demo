// A cross-section of an eight-pole motor with magnets inside the rotor. The rotor takes the
// colour of the temperature on the recorder; the rest is what can be measured directly.
import { node } from "./recorder.mjs";

const SLOTS = 48, POLES = 8;
const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)].map((v) => v.toFixed(2));

/** Paper green when cool, through amber, to the red of the pen when hot. */
export function heat(t) {
  const stops = [[20, [203, 222, 209]], [60, [240, 200, 120]], [95, [230, 120, 50]], [130, [200, 20, 40]]];
  const c = Math.min(130, Math.max(20, t));
  const k = stops.findIndex(([at]) => c <= at);
  const [b, to] = stops[Math.max(1, k)], [a, from] = stops[Math.max(1, k) - 1];
  const f = (c - a) / (b - a);
  return `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * f)).join(" ")})`;
}

export function drawMotor(svg) {
  svg.replaceChildren();
  svg.setAttribute("viewBox", "-122 -122 244 244");
  svg.append(node("circle", { class: "frame", r: 118 }), node("circle", { class: "water", r: 111 }), node("circle", { class: "stator", r: 104 }));
  let coils = "";
  for (let i = 0; i < SLOTS; i++) {
    const a = (i * 2 * Math.PI) / SLOTS, w0 = 0.032, w1 = 0.04;
    coils += `M${polar(91, a - w1)}L${polar(91, a + w1)}L${polar(70, a + w0)}L${polar(70, a - w0)}Z`;
  }
  svg.append(node("path", { class: "coils", d: coils }), node("circle", { class: "gap", r: 66.5 }));
  const rotor = node("g", { class: "rotor" });
  rotor.append(node("circle", { class: "iron", r: 64.5 }));
  let magnets = "";
  for (let i = 0; i < POLES; i++) {
    const a = (i * 2 * Math.PI) / POLES;
    for (const side of [-1, 1]) {
      // Each pole holds two magnets in a V that opens towards the air gap.
      const inner = [44, a + side * 0.05], outer = [59, a + side * 0.3];
      const [x1, y1] = polar(...inner).map(Number), [x2, y2] = polar(...outer).map(Number);
      const len = Math.hypot(x2 - x1, y2 - y1), nx = (-(y2 - y1) / len) * 2.6, ny = ((x2 - x1) / len) * 2.6;
      magnets += `M${x1 + nx} ${y1 + ny}L${x2 + nx} ${y2 + ny}L${x2 - nx} ${y2 - ny}L${x1 - nx} ${y1 - ny}Z`;
    }
  }
  rotor.append(node("path", { class: "magnets", d: magnets }), node("circle", { class: "shaft", r: 27 }));
  svg.append(rotor);
  svg.append(node("text", { class: "value", "text-anchor": "middle", y: 9, id: "rotor-value" }, ""));
}
