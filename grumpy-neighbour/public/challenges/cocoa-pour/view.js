// Cocoa Pour, browser half: a mug that fills while the button is held, and the line to stop at.
import { FULL } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { CREAM, GOLD, INK, OUTLINE, WARM } from "../../art/theme.js";
import { TAU } from "../../kit/motion.js";
import { lane, mark, sign, stretch } from "../../kit/widgets.js";

const MUG = { x: 556, y: 140, w: 86, h: 165 };
const COCOA = "#9a623f";
const MISS = "#ff8a5c";
const BACK = "rgba(8, 12, 28, 0.72)";
const heightOf = (part) => MUG.y + MUG.h - Math.max(0, Math.min(1, part)) * MUG.h;

// The mug: cocoa up to `fill`, a gold band around `line`, a stream while pouring, a spill when over.
function drawMug(surface, layer, { fill, line, band, pouring, over, label, time }) {
  const middle = MUG.x + MUG.w / 2;
  surface.arc(layer, { x: MUG.x + MUG.w + 1, y: MUG.y + MUG.h / 2, r: 15, from: -TAU / 4, to: TAU / 4, colour: CREAM, width: 6 });
  surface.box(layer, { ...MUG, radius: 8, colour: BACK });
  if (fill > 0.02) surface.box(layer, { x: MUG.x + 3, y: heightOf(fill), w: MUG.w - 6, h: fill * MUG.h - 3, radius: 5, colour: COCOA });
  surface.box(layer, { x: MUG.x, y: heightOf(line + band), w: MUG.w, h: 2 * band * MUG.h, colour: GOLD, alpha: 0.35 });
  surface.trail(layer, { x: MUG.x - 9, y: heightOf(line) }, { x: MUG.x + MUG.w + 9, y: heightOf(line) }, { colour: GOLD, width: 3 });
  surface.box(layer, { ...MUG, radius: 8, colour: CREAM, stroke: 3 });
  if (pouring) surface.trail(layer, { x: middle, y: MUG.y - 12 }, { x: middle, y: heightOf(fill) }, { colour: COCOA, width: 5 + Math.sin(time * 20) });
  if (over) {
    surface.box(layer, { x: MUG.x - 8, y: MUG.y - 6, w: MUG.w + 16, h: 10, radius: 5, colour: COCOA });
    for (const side of [-1, 1]) surface.disc(layer, { x: middle + side * (MUG.w / 2 + 5), y: MUG.y + 14 + ((time * 60) % 40), r: 4, colour: COCOA });
  }
  surface.text(layer, { x: middle, y: MUG.y + MUG.h + 8, value: label, size: 12, weight: 700, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
}

export default {
  id: "cocoa-pour",
  name: "Cocoa Pour",
  hint: () => "Cocoa up to the line. Not a drop over; I've just mopped.",
  how: "Hold the button to pour cocoa. Let go when it reaches the gold line: over the rim is a mess.",
  button: "POUR",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const mugs = io.spec.mugs;
    const band = io.spec.band / FULL;
    const results = mugs.map(() => -1);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const shown = mine ?? cast[0];
        const index = hold ? 0 : Math.min(shared.mug, mugs.length - 1);
        const mug = mugs[index];
        const phase = hold ? 0 : shown?.slots.phase ?? 0;
        const fill = hold ? 0 : (shown?.slots.fill ?? 0) / 250;
        const last = shown?.slots.last ?? 0;
        const line = mug.line / FULL;
        if (phase >= 2) results[index] = last;
        tally.set(count(cast, mine, (member) => `${member.slots.spot}/${mugs.length}`));

        lane(surface, layer, { label: "MUGS", colour: GOLD });
        if (!hold && phase < 2) stretch(surface, layer, { from: index / mugs.length, to: (index + shared.cursor / mug.slot) / mugs.length, colour: INK, alpha: 0.25 });
        mugs.forEach((each, i) => {
          const at = (i + 0.5) / mugs.length;
          const got = results[i];
          if (got >= 90) mark(surface, layer, { at, state: "done" });
          else if (got >= 50) mark(surface, layer, { at, state: "shown", colour: WARM });
          else if (got >= 0) mark(surface, layer, { at, state: "past", colour: MISS });
          else mark(surface, layer, { at, state: i === index ? "todo" : "wait", time });
        });
        drawMug(surface, layer, { fill, line, band, pouring: phase === 1, over: phase === 3, label: `mug ${index + 1} of ${mugs.length}`, time });

        const poses = {};
        for (const member of cast) {
          const pours = !hold && member.slots.phase === 1;
          poses[member.seat] = pours ? { armR: 1.9 + Math.sin(time * 9) * 0.08, armL: 0.6 } : { armR: 0.3, armL: 0.3 };
        }
        if (hold) return { say: "Hold to pour, let go at the gold line", poses };
        if (phase === 0) {
          sign(surface, layer, { text: mine ? "POUR!" : "THEIR MUG", colour: GOLD, loud: Boolean(mine), time });
          return mine ? { key: "act", say: "Hold to pour the cocoa", now: true, poses } : { say: "They pour the cocoa", poses };
        }
        if (phase === 1) {
          const close = fill >= line - band;
          sign(surface, layer, { text: close ? "LET GO!" : "HOLD…", colour: close ? GOLD : INK, loud: close && Boolean(mine), time });
          return mine ? { key: "act", say: close ? "Let go now!" : "Keep holding until the gold line", now: close, poses } : { say: "They stop at the gold line", poses };
        }
        if (phase === 3) {
          sign(surface, layer, { text: "MESS!", colour: MISS });
          return { say: "Over the rim: let go sooner", poses };
        }
        const low = fill < line;
        sign(surface, layer, { text: last >= 90 ? "SPOT ON!" : low ? "STINGY" : "TOO FULL", colour: last >= 90 ? GOLD : last >= 50 ? WARM : MISS });
        return { say: last >= 90 ? "Right on the line" : low ? "Too little: hold longer" : "Too much: let go sooner", poses };
      },
      unmount() {},
    };
  },
};
