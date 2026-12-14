// Widgets every challenge draws with: a lane for what happens over time, one big word for now, a gauge for a level.
import { DISPLAY, GOLD, INK, OUTLINE } from "../art/theme.js";
import { TAU } from "./motion.js";

// The board keeps to the middle of the frame: the corners of the screen belong to the page.
export const LANE = { x: 200, y: 84, w: 400, h: 42 };
// The part of the frame's width the board may draw in, labels and gauge included.
export const BOARD = { left: 180, right: 672 };
const BACK = "rgba(8, 12, 28, 0.72)";
const mid = LANE.y + LANE.h / 2;
export const laneX = (at) => LANE.x + Math.max(0, Math.min(1, at)) * LANE.w;

// The band itself, with a word at its left end.
export function lane(surface, layer, { label = "", colour = INK } = {}) {
  surface.box(layer, { x: LANE.x, y: LANE.y, w: LANE.w, h: LANE.h, radius: LANE.h / 2, colour: BACK });
  surface.box(layer, { x: LANE.x, y: LANE.y, w: LANE.w, h: LANE.h, radius: LANE.h / 2, colour, stroke: 2, alpha: 0.7 });
  if (label) surface.text(layer, { x: LANE.x - 12, y: mid, value: label, size: 17, weight: 800, align: "right", baseline: "middle", colour, outline: OUTLINE });
}

// A stretch of the lane, from and to as parts of the whole.
export function stretch(surface, layer, { from, to, colour, alpha = 1 }) {
  const x = laneX(from);
  const w = Math.max(4, laneX(to) - x - 3);
  surface.box(layer, { x, y: LANE.y + 7, w, h: LANE.h - 14, radius: Math.min(10, w / 2), colour, alpha });
}

// A moment on the lane. state: "todo" (a ring), "done" (filled and lit), "past" (missed, faint), "shown" (a soft dot).
export function mark(surface, layer, { at, state = "todo", colour = GOLD, time = 0 }) {
  const x = laneX(at);
  if (state === "done") surface.disc(layer, { x, y: mid, r: 14, colour, glow: { colour, blur: 14 } });
  else if (state === "shown") surface.disc(layer, { x, y: mid, r: 13, colour });
  else if (state === "wait") surface.disc(layer, { x, y: mid, r: 8, colour: INK, alpha: 0.5 });
  else surface.disc(layer, { x, y: mid, r: 12 + Math.sin(time * 10) * 1.5, colour, stroke: 4, alpha: state === "past" ? 0.35 : 1 });
}

export function cursor(surface, layer, { at, colour = INK }) {
  const x = laneX(at);
  surface.trail(layer, { x, y: LANE.y - 6 }, { x, y: LANE.y + LANE.h + 6 }, { colour, width: 4 });
}

// The one word for what to do now. `loud` makes it swell: use it for the moment to act.
export function sign(surface, layer, { text, colour = INK, loud = false, time = 0 }) {
  const size = loud ? 58 + Math.sin(time * 12) * 5 : 44;
  surface.text(layer, {
    x: 400, y: 182, value: text, size, weight: 900, family: DISPLAY, align: "center", baseline: "middle",
    colour, outline: { colour: "rgba(8, 12, 28, 0.9)", width: 8 }, alpha: loud ? 1 : 0.92,
  });
}

// A live level against the line it has to cross. value and line are 0 to 1.
export function gauge(surface, layer, { value, line, colour = GOLD, label = "" }) {
  const x = 632;
  const y = 150;
  const h = 120;
  surface.box(layer, { x, y, w: 26, h, radius: 8, colour: BACK });
  const fill = Math.max(0, Math.min(1, value)) * (h - 6);
  if (fill > 2) surface.box(layer, { x: x + 3, y: y + h - 3 - fill, w: 20, h: fill, radius: 6, colour: value >= line ? colour : INK, alpha: value >= line ? 1 : 0.55 });
  surface.box(layer, { x, y, w: 26, h, radius: 8, colour: INK, stroke: 2, alpha: 0.8 });
  const ly = y + h - 3 - line * (h - 6);
  surface.trail(layer, { x: x - 6, y: ly }, { x: x + 32, y: ly }, { colour: GOLD, width: 3 });
  if (label) surface.text(layer, { x: x + 13, y: y + h + 8, value: label, size: 12, weight: 700, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
}

// One lamp per performer: lit while that performer is "on". For a challenge the whole party plays.
export function lamps(surface, layer, { cast, lit }) {
  const step = Math.min(44, LANE.w / Math.max(1, cast.length));
  const from = 400 - ((cast.length - 1) * step) / 2;
  cast.forEach((member, i) => {
    const on = lit(member);
    surface.disc(layer, { x: from + i * step, y: LANE.y + LANE.h + 20, r: on ? 10 : 7, colour: member.colour, alpha: on ? 1 : 0.45, glow: on ? { colour: member.colour, blur: 12 } : undefined });
  });
}

export const ring = (surface, layer, { x, y, r, part, colour = GOLD }) =>
  surface.arc(layer, { x, y, r, from: -TAU / 4, to: -TAU / 4 + TAU * Math.max(0, Math.min(1, part)), colour, width: 5 });
