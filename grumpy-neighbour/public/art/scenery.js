// What stands around the houses: the night sky, the hills, firs, lamps and falling snow. Pure functions.
import { DARK, FIR, HILL, INK, NIGHT, SNOW, SNOW_DEEP, SNOW_SHADE, WARM, WOOD, shade } from "./theme.js";

// A number from 0 to 1 that depends only on its arguments.
export const hash = (a, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// The back layer, painted once: `view` is the whole screen in street units, the scene starts `view.top` down.
export function sky(surface, layer, { seed, view, horizon, floor, moon = { x: view.w * 0.68, y: view.top + 58 } }) {
  const line = view.top + horizon;
  surface.box(layer, { x: 0, y: 0, w: view.w, h: line + 2, colour: { linear: [0, 0, 0, line], stops: [[0, NIGHT], [0.6, "#1b2852"], [0.9, "#33457c"], [1, "#4d5b91"]] } });
  const stars = Math.round(view.w / 9);
  for (let i = 0; i < stars; i++) {
    const big = i % 7 === 0;
    surface.disc(layer, { x: hash(seed % 997, i) * view.w, y: hash(seed % 991, i + 0.5) * (line - 70), r: big ? 1.9 : 1.1, colour: INK, alpha: 0.3 + hash(i, 3) * 0.6 });
  }
  surface.disc(layer, { x: moon.x, y: moon.y, r: 60, colour: { radial: [moon.x, moon.y, 20, moon.x, moon.y, 60], stops: [[0, "rgba(246, 240, 216, 0.3)"], [1, "rgba(246, 240, 216, 0)"]] } });
  surface.disc(layer, { x: moon.x, y: moon.y, r: 25, colour: "#f6f0d8" });
  surface.disc(layer, { x: moon.x - 8, y: moon.y - 5, r: 5, colour: "#e2dcc2", alpha: 0.7 });
  surface.disc(layer, { x: moon.x + 7, y: moon.y + 8, r: 3.5, colour: "#e2dcc2", alpha: 0.7 });

  // Far hills, a village on them, firs along the ridge.
  for (let i = 0; i * 260 < view.w + 400; i++) {
    const x = i * 260 - 120 + hash(seed, i) * 90;
    const ry = 46 + hash(seed, i + 9) * 46;
    surface.ellipse(layer, { x, y: line + 6, rx: 230, ry, colour: i % 2 ? HILL : shade(HILL, -0.12) });
    for (let k = 0; k < 4; k++) {
      const lx = x - 130 + hash(seed + k, i) * 260;
      const ly = line - ry * 0.45 + hash(seed + k, i + 4) * 14;
      if (k < 2) surface.box(layer, { x: lx, y: ly, w: 3, h: 3, colour: WARM, alpha: 0.75 });
      else surface.poly(layer, { points: [{ x: lx - 6, y: ly + 8 }, { x: lx, y: ly - 12 }, { x: lx + 6, y: ly + 8 }], colour: shade(HILL, -0.3) });
    }
  }
  surface.box(layer, {
    x: 0, y: line, w: view.w, h: view.h - line,
    colour: { linear: [0, line, 0, Math.max(view.top + floor + 1, view.h)], stops: [[0, SNOW], [Math.min(0.99, (floor - horizon) / (Math.max(view.top + floor + 1, view.h) - line)), SNOW_SHADE], [1, view.h > view.top + floor + 40 ? SNOW_DEEP : SNOW_SHADE]] },
  });
}

// Light lying on the snow: soft at the edge, so it reads as light and not as a stain.
export function pool(surface, layer, { x, y, rx, ry, alpha = 0.2 }) {
  for (let i = 0; i < 7; i++) surface.ellipse(layer, { x, y, rx: rx * (1 - i * 0.12), ry: ry * (1 - i * 0.12), colour: "#ffdf9a", alpha: alpha * 0.45 });
}

export function fir(surface, layer, { x, y, size = 1 }) {
  const h = 120 * size;
  const w = 46 * size;
  surface.ellipse(layer, { x, y: y + 2, rx: w * 0.8, ry: 6 * size, colour: "rgba(10, 16, 40, 0.16)" });
  surface.box(layer, { x: x - 5 * size, y: y - 16 * size, w: 10 * size, h: 18 * size, colour: WOOD });
  for (let i = 0; i < 3; i++) {
    const base = y - 12 * size - i * h * 0.27;
    const half = w * (1 - i * 0.24);
    const tip = base - h * 0.42;
    surface.poly(layer, { points: [{ x: x - half, y: base }, { x, y: tip }, { x: x + half, y: base }], colour: i % 2 ? FIR : shade(FIR, -0.16) });
    surface.poly(layer, { points: [{ x: x - half * 0.5, y: base - h * 0.2 }, { x, y: tip - 2 }, { x: x + half * 0.5, y: base - h * 0.2 }, { x: x + half * 0.2, y: base - h * 0.15 }, { x: x - half * 0.15, y: base - h * 0.22 }], colour: SNOW });
  }
}

export function lamp(surface, layer, { x, y, time = 0 }) {
  const flicker = 0.9 + Math.sin(time * 7 + x) * 0.05;
  pool(surface, layer, { x, y: y + 26, rx: 96, ry: 24, alpha: 0.2 * flicker });
  surface.box(layer, { x: x - 3, y: y - 118, w: 6, h: 120, radius: 3, colour: DARK });
  surface.box(layer, { x: x - 8, y: y - 6, w: 16, h: 8, radius: 3, colour: DARK });
  surface.disc(layer, { x, y: y - 128, r: 34, colour: { radial: [x, y - 128, 4, x, y - 128, 34], stops: [[0, "rgba(255, 210, 122, 0.55)"], [1, "rgba(255, 210, 122, 0)"]] }, alpha: flicker });
  surface.box(layer, { x: x - 9, y: y - 140, w: 18, h: 24, radius: 4, colour: WARM });
  surface.box(layer, { x: x - 12, y: y - 146, w: 24, h: 7, radius: 3, colour: DARK });
  surface.ellipse(layer, { x, y: y - 147, rx: 11, ry: 4, colour: SNOW });
}

export function snowman(surface, layer, { x, y }) {
  surface.ellipse(layer, { x, y: y + 2, rx: 26, ry: 6, colour: "rgba(10, 16, 40, 0.16)" });
  surface.disc(layer, { x, y: y - 18, r: 20, colour: "#f3f6fb" });
  surface.disc(layer, { x, y: y - 46, r: 14, colour: "#f3f6fb" });
  surface.box(layer, { x: x - 13, y: y - 38, w: 26, h: 6, radius: 3, colour: "#e84a5f" });
  surface.disc(layer, { x: x - 5, y: y - 49, r: 1.8, colour: DARK });
  surface.disc(layer, { x: x + 5, y: y - 49, r: 1.8, colour: DARK });
  surface.poly(layer, { points: [{ x, y: y - 46 }, { x: x + 12, y: y - 43 }, { x, y: y - 42 }], colour: "#f4a261" });
  surface.box(layer, { x: x - 9, y: y - 70, w: 18, h: 12, radius: 2, colour: DARK });
  surface.box(layer, { x: x - 14, y: y - 60, w: 28, h: 4, radius: 2, colour: DARK });
}

// Snow falling over the whole screen: `left` and `top` are the screen's corner in the layer's own space.
export function snowfall(surface, layer, { left, top, w, h, time }) {
  const flakes = Math.round(w / 11);
  for (let i = 0; i < flakes; i++) {
    const speed = 22 + hash(i, 1) * 36;
    const x = (hash(i, 2) * w + Math.sin(time * 0.6 + i) * 14 + time * 6) % w;
    const y = (hash(i, 3) * h + time * speed) % h;
    surface.disc(layer, { x: left + x, y: top + y, r: 1.1 + hash(i, 4) * 1.7, colour: "#ffffff", alpha: 0.45 + hash(i, 5) * 0.45 });
  }
}
