// Sleigh in Tunnel, browser half: the sleigh glides along the lane into a dark tunnel; a gold line marks the way out.
import { live, tally as count } from "../../kit/panel.js";
import { DARK, GOLD, GRUMPY, INK, PALETTE, PINE, WARM } from "../../art/theme.js";
import { LANE, cursor, lane, laneX, mark, sign } from "../../kit/widgets.js";
import { MISSED, placeOf } from "./rules.js";

const SHOWN = 24;
const MISS = "#ff8a5c";
const mid = LANE.y + LANE.h / 2;

function sleigh(surface, layer, at, colour, alpha = 1) {
  const x = laneX(at);
  surface.box(layer, { x: x - 16, y: mid - 15, w: 8, h: 12, radius: 3, colour, alpha });
  surface.disc(layer, { x: x - 1, y: mid - 9, r: 7, colour: WARM, alpha });
  surface.box(layer, { x: x - 16, y: mid - 7, w: 32, h: 12, radius: 5, colour, alpha });
  surface.trail(layer, { x: x - 18, y: mid + 9 }, { x: x + 20, y: mid + 9 }, { colour: INK, width: 3, alpha });
}

// What one answer was worth, in words: the press's distance from the way out, in ticks.
function verdict(spec, off) {
  if (Math.abs(off) <= spec.full) return { text: "SPOT ON!", colour: GOLD, good: true };
  if (Math.abs(off) < spec.far) return { text: off < 0 ? "A BIT EARLY" : "A BIT LATE", colour: WARM, good: true };
  return { text: off < 0 ? "TOO EARLY" : "TOO LATE", colour: MISS, good: false };
}

export default {
  id: "sleigh-in-tunnel",
  name: "Sleigh in Tunnel",
  hint: () => "I never know when the sleigh comes out of that tunnel.",
  how: "A sleigh glides into the tunnel. Press once, at the moment it would reach the gold line.",
  button: "NOW",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const spec = io.spec;
    const from = spec.from / 100;
    const to = spec.to / 100;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const tick = hold ? 0 : shared.tick;
        const shown = mine ?? cast[0];
        tally.set(count(cast, mine, (member) => `${member.slots.hits}/${spec.sleighs.length}`));

        lane(surface, layer, { label: "TRACK", colour: INK });
        let inside = 0;
        let said = null;
        const seen = [];
        const found = [];
        spec.sleighs.forEach((one, i) => {
          const code = shown?.slots[`e${i}`] ?? 0;
          const at = hold && i === 0 ? 0 : placeOf(one, tick);
          if (code === 0) {
            if (tick >= one.enter) inside += 1;
            if (at >= 0 && at <= from) sleigh(surface, layer, at, PALETTE[0]);
            else if (spec.clear && at > from && at < to) seen.push(at);
          } else if (code === MISSED) {
            if (tick - one.exit - spec.far <= SHOWN) said = { text: "MISSED", colour: MISS, good: false };
          } else if (tick - (one.exit + code - 128) <= SHOWN) {
            said = verdict(spec, code - 128);
            found.push({ at: placeOf(one, one.exit + code - 128), colour: said.good ? PALETTE[0] : GRUMPY });
          }
        });

        const x = laneX(from);
        surface.box(layer, { x, y: LANE.y - 5, w: laneX(to) - x, h: LANE.h + 10, radius: 12, colour: DARK, alpha: spec.clear ? 0.7 : 1 });
        surface.box(layer, { x, y: LANE.y - 5, w: laneX(to) - x, h: LANE.h + 10, radius: 12, colour: PINE, stroke: 2, alpha: 0.8 });
        if (!seen.length && !found.length) surface.text(layer, { x: (x + laneX(to)) / 2, y: mid, value: "TUNNEL", size: 13, weight: 800, align: "center", baseline: "middle", colour: INK, alpha: 0.55 });
        for (const at of seen) sleigh(surface, layer, at, PALETTE[0], 0.4);
        cursor(surface, layer, { at: to, colour: GOLD });
        if (said?.good) mark(surface, layer, { at: to, state: "done" });
        for (const one of found) sleigh(surface, layer, one.at, one.colour);

        const poses = {};
        for (const member of cast) poses[member.seat] = said ? { armL: said.good ? 2.7 : 0.2, armR: said.good ? 2.7 : 0.2, bob: said.good ? 4 : 0 } : { armR: inside ? 2.2 : 0.3 };
        if (hold) {
          sign(surface, layer, { text: "WATCH", colour: INK });
          return { say: "Watch the sleigh's speed. Press when it would reach the gold line", poses };
        }
        const left = (shown?.slots.got ?? 0) < spec.sleighs.length;
        if (said) sign(surface, layer, { text: said.text, colour: said.colour });
        else if (!left) sign(surface, layer, { text: "DONE!", colour: GOLD });
        else if (inside) sign(surface, layer, { text: mine ? "WHEN?" : "THEIR TURN", colour: GOLD, loud: Boolean(mine), time: time / 3 });
        else sign(surface, layer, { text: "WATCH", colour: INK });

        if (!left) return { say: "Every sleigh is through", poses };
        if (!mine) return { say: "They press when the hidden sleigh would come out", poses };
        if (inside > 1) return { key: "act", say: "Two sleighs are inside: one press for each, at the gold line", poses };
        if (inside) return { key: "act", say: "Press once, when the hidden sleigh would reach the gold line", poses };
        return { say: "Watch how fast the sleigh glides", poses };
      },
      unmount() {},
    };
  },
};
