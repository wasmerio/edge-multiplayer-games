// Street geometry and walking, shared by the rules and the view.
import { HOUSES } from "./journey.js";

// The frame every screen shows in full, in street units. A wider or taller screen sees more around it.
// Its lowest part, below the walk, is kept free for the prompt.
export const VIEW = { w: 800, h: 500 };
export const STREET = { start: 140, first: 760, gap: 720, top: 318, bottom: 420, speed: 6, zone: 170, door: 70, beyond: 150, reach: 28 };

export const gateX = (house) => STREET.first + house * STREET.gap;
export const LENGTH = gateX(HOUSES - 1) + 420;

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

export function walk(p, mx, my, lo, hi) {
  const length = Math.max(1, Math.hypot(mx, my));
  p.x = clamp(p.x + (mx / length) * STREET.speed, lo, hi);
  p.y = clamp(p.y + (my / length) * STREET.speed * 0.7, STREET.top, STREET.bottom);
}

// Porch spots for a cast of this size, left to right.
export function spots(house, cast) {
  const step = Math.min(64, 260 / Math.max(1, cast));
  return Array.from({ length: cast }, (_, j) => ({ x: gateX(house) + (j - (cast - 1) / 2) * step, y: STREET.top + 8 }));
}

// Where seat i of n starts a street, and where a straggler lands when the bell rings.
export const startSpot = (i, n) => ({ x: STREET.start + (i % 4) * 44, y: STREET.top + 24 + Math.floor(i / 4) * 44 + (i % 2) * 14 });
export const gatherSpot = (house, i) => ({ x: gateX(house) - 120 + (i % 4) * 60, y: STREET.top + 40 + Math.floor(i / 4) * 40 });
