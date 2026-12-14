// A house and its neighbour: a pure function of the house's look and mood.
import { TAU } from "../kit/motion.js";
import { pool } from "./scenery.js";
import { CREAM, DARK, FIR, GLASS, GOLD, GRUMPY, INK, SKIN, SNOW, SNOW_SHADE, WARM, shade } from "./theme.js";

const LIGHTS = ["#e84a5f", "#ffd166", "#52b788", "#4d8dff"];
const TOP = 150;
const BASE = 300;

function pane(surface, layer, { x, y, w, h, lit, glad, cross = true }) {
  surface.box(layer, { x: x - 5, y: y - 5, w: w + 10, h: h + 10, radius: 4, colour: CREAM });
  surface.box(layer, {
    x, y, w, h, radius: 2, glow: lit ? { colour: WARM, blur: glad ? 30 : 16 } : undefined,
    colour: lit ? { linear: [0, y, 0, y + h], stops: [[0, "#ffe6a3"], [1, "#ffb65c"]] } : { linear: [0, y, 0, y + h], stops: [[0, GLASS], [1, "#2a3760"]] },
  });
  if (cross) {
    surface.trail(layer, { x: x + w / 2, y }, { x: x + w / 2, y: y + h }, { colour: CREAM, width: 3 });
    surface.trail(layer, { x, y: y + h / 2 }, { x: x + w, y: y + h / 2 }, { colour: CREAM, width: 3 });
  }
}

// The neighbour at the left window: a nightcap and a scowl, or a red cap and a grin.
function neighbour(surface, layer, { x, y, mood }) {
  const glad = mood >= 2;
  surface.box(layer, { x: x - 17, y: y + 11, w: 34, h: 14, radius: 7, colour: glad ? "#b3413f" : "#55607e" });
  surface.disc(layer, { x, y, r: 13, colour: glad ? SKIN : "#d3c2b6" });
  surface.poly(layer, { points: [{ x: x - 13, y: y - 6 }, { x: x + 13, y: y - 6 }, { x: x + 17, y: y - 26 }], colour: glad ? "#d8404f" : "#6c7693" });
  surface.box(layer, { x: x - 14, y: y - 10, w: 28, h: 6, radius: 3, colour: INK });
  surface.disc(layer, { x: x + 17, y: y - 26, r: 4, colour: INK });
  surface.disc(layer, { x: x - 5, y: y - 1, r: 1.8, colour: DARK });
  surface.disc(layer, { x: x + 5, y: y - 1, r: 1.8, colour: DARK });
  if (glad) {
    surface.disc(layer, { x: x - 8, y: y + 4, r: 2.6, colour: "#f08f8a", alpha: 0.7 });
    surface.disc(layer, { x: x + 8, y: y + 4, r: 2.6, colour: "#f08f8a", alpha: 0.7 });
    surface.arc(layer, { x, y: y + 2, r: mood === 3 ? 7 : 5, from: TAU * 0.08, to: TAU * 0.42, colour: DARK, width: 2 });
  } else {
    surface.arc(layer, { x, y: y + 11, r: 6, from: TAU * 0.6, to: TAU * 0.9, colour: DARK, width: 2 });
    surface.trail(layer, { x: x - 9, y: y - 6 }, { x: x - 2, y: y - 3 }, { colour: DARK, width: 2 });
    surface.trail(layer, { x: x + 9, y: y - 6 }, { x: x + 2, y: y - 3 }, { colour: DARK, width: 2 });
  }
}

export function house(surface, layer, { x, look, mood = 0, active = false, finale = false, knock = 0, time = 0 }) {
  const left = x - 110;
  const right = x + 110;
  const lit = mood >= 2;
  const glad = mood === 3;
  const eaves = [{ x: left - 24, y: TOP + 8 }, { x, y: TOP - 88 }, { x: right + 24, y: TOP + 8 }];

  // The windows' light on the snow.
  if (lit) pool(surface, layer, { x, y: BASE + 16, rx: 176, ry: 26, alpha: glad ? 0.26 : 0.16 });

  // Chimney and its smoke.
  const cx = x + 56;
  surface.box(layer, { x: cx - 13, y: TOP - 78, w: 26, h: 62, colour: shade(look.wall, -0.3) });
  surface.box(layer, { x: cx - 17, y: TOP - 84, w: 34, h: 11, radius: 5, colour: SNOW });
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.3 + i / 3) % 1;
    surface.disc(layer, { x: cx + Math.sin(t * 5 + i) * 5 + t * 20, y: TOP - 90 - t * 52, r: 4 + t * 8, colour: INK, alpha: (1 - t) * (lit ? 0.4 : 0.26) });
  }

  // Gable and wall.
  surface.poly(layer, { points: [{ x: left, y: TOP + 1 }, { x, y: TOP - 72 }, { x: right, y: TOP + 1 }], colour: shade(look.wall, -0.14) });
  surface.box(layer, { x: left, y: TOP, w: 220, h: BASE - TOP, colour: { linear: [0, TOP, 0, BASE], stops: [[0, look.wall], [1, shade(look.wall, -0.22)]] } });
  for (let y = TOP + 22; y < BASE - 14; y += 22) surface.trail(layer, { x: left + 4, y }, { x: right - 4, y }, { colour: DARK, width: 1.5, alpha: 0.12 });
  surface.box(layer, { x: left - 4, y: BASE - 12, w: 228, h: 12, colour: shade(look.wall, -0.45) });

  // The attic window, then the roof's edge under its snow.
  surface.disc(layer, { x, y: TOP - 30, r: 13, colour: CREAM });
  surface.disc(layer, { x, y: TOP - 30, r: 9, colour: lit ? WARM : GLASS, glow: glad ? { colour: WARM, blur: 16 } : undefined });
  surface.poly(layer, { points: eaves, colour: look.roof, stroke: 22, closed: false });
  surface.poly(layer, { points: eaves.map((p) => ({ x: p.x, y: p.y - 7 })), colour: SNOW, stroke: 11, closed: false });
  for (const p of eaves) surface.disc(layer, { x: p.x, y: p.y - 6, r: 8, colour: SNOW });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const ix = x + side * (128 - i * 13);
      const iy = TOP + 9 - i * 9;
      surface.poly(layer, { points: [{ x: ix - 3, y: iy }, { x: ix + 3, y: iy }, { x: ix, y: iy + 10 + (i % 2) * 5 }], colour: SNOW, alpha: 0.9 });
    }
  }
  if (finale) surface.text(layer, { x, y: TOP - 108, value: "★", size: 30, colour: GOLD, align: "center", baseline: "middle", glow: { colour: GOLD, blur: 12 } });

  // Windows: the neighbour looks out of the left one.
  for (const side of [-1, 1]) {
    const wx = x + side * 66 - 24;
    surface.box(layer, { x: wx - 15, y: 184, w: 9, h: 48, radius: 2, colour: look.door });
    surface.box(layer, { x: wx + 54, y: 184, w: 9, h: 48, radius: 2, colour: look.door });
    pane(surface, layer, { x: wx, y: 186, w: 48, h: 44, lit, glad, cross: side === 1 });
    if (side === -1) neighbour(surface, layer, { x: wx + 24, y: 212, mood });
    surface.box(layer, { x: wx - 9, y: 230, w: 66, h: 8, radius: 4, colour: SNOW });
  }

  // Door, and a flash when the neighbour knocks.
  surface.box(layer, { x: x - 28, y: 220, w: 56, h: 80, radius: 6, colour: CREAM });
  surface.box(layer, { x: x - 22, y: 226, w: 44, h: 74, radius: 4, colour: look.door, glow: knock > 0 ? { colour: WARM, blur: 28 * knock } : undefined });
  surface.box(layer, { x: x - 15, y: 233, w: 30, h: 26, radius: 3, colour: shade(look.door, -0.2) });
  surface.box(layer, { x: x - 15, y: 265, w: 30, h: 28, radius: 3, colour: shade(look.door, -0.2) });
  surface.disc(layer, { x: x + 15, y: 264, r: 3, colour: GOLD });
  if (lit) {
    surface.disc(layer, { x, y: 246, r: 10, colour: FIR, stroke: 6 });
    surface.disc(layer, { x, y: 256, r: 3, colour: "#e84a5f" });
  }
  surface.box(layer, { x: x - 13, y: 201, w: 26, h: 15, radius: 3, colour: CREAM });
  surface.text(layer, { x, y: 209, value: String(look.number), size: 11, weight: 800, colour: DARK, align: "center", baseline: "middle" });
  // A lantern by the door: lit once somebody is glad in there.
  surface.box(layer, { x: x + 36, y: 236, w: 12, h: 18, radius: 3, colour: lit ? WARM : "#414a68", glow: lit ? { colour: WARM, blur: 18 } : undefined });
  surface.box(layer, { x: x + 34, y: 232, w: 16, h: 5, radius: 2, colour: DARK });

  // Snow at the foot of the wall, a step, two bushes.
  surface.ellipse(layer, { x, y: BASE + 3, rx: 150, ry: 11, colour: SNOW });
  surface.box(layer, { x: x - 36, y: BASE - 5, w: 72, h: 11, radius: 4, colour: SNOW_SHADE });
  surface.box(layer, { x: x - 38, y: BASE - 8, w: 76, h: 6, radius: 3, colour: SNOW });
  for (const side of [-1, 1]) {
    const bx = x + side * 122;
    surface.disc(layer, { x: bx, y: BASE - 12, r: 20, colour: FIR });
    surface.ellipse(layer, { x: bx, y: BASE - 24, rx: 17, ry: 10, colour: SNOW });
  }

  // A delighted house hangs its lights along the roof.
  if (glad) {
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const from = t < 0.5 ? eaves[0] : eaves[1];
      const to = t < 0.5 ? eaves[1] : eaves[2];
      const u = t < 0.5 ? t * 2 : t * 2 - 1;
      const on = Math.floor(time * 3 + i) % 2 === 0;
      const colour = LIGHTS[i % LIGHTS.length];
      surface.disc(layer, { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u + 15, r: 4.5, colour, alpha: on ? 1 : 0.45, glow: on ? { colour, blur: 10 } : undefined });
    }
  }
  // A grumpy house has its own small cloud.
  if (mood <= 1 && !active) {
    const gx = x - 62;
    const bob = Math.sin(time * 1.3 + x) * 2;
    for (const [dx, dy, r] of [[-12, 0, 9], [0, -5, 12], [13, 0, 9]]) surface.disc(layer, { x: gx + dx, y: 166 + dy + bob, r, colour: GRUMPY, alpha: mood === 1 ? 0.95 : 0.6 });
  }
}
