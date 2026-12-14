// Exact Change, browser half: the sum as the big word, the hat as the gauge, one coin per caroller.
import { coinOf } from "./rules.js";
import { live } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { cursor, gauge, lane, sign, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const ENDED = ["", "EXACT!", "OVER!", "TOO LATE"];

// One coin: its value on a disc, bright while it is the one a press drops.
function coin(surface, layer, { x, value, colour, lit, count }) {
  surface.disc(layer, { x, y: 250, r: lit ? 21 : 16, colour, alpha: lit ? 1 : 0.5, glow: lit ? { colour, blur: 14 } : undefined });
  surface.disc(layer, { x, y: 250, r: lit ? 21 : 16, colour: INK, stroke: 2, alpha: lit ? 0.9 : 0.4 });
  surface.text(layer, { x, y: 251, value: String(value), size: lit ? 22 : 17, weight: 900, align: "center", baseline: "middle", colour: INK, outline: OUTLINE });
  if (count) surface.text(layer, { x, y: 280, value: `×${count}`, size: 13, weight: 800, align: "center", baseline: "middle", colour: INK, outline: OUTLINE });
}

export default {
  id: "exact-change",
  name: "Exact Change",
  hint: () => "I want exact change in that hat. Exact. I do not give change.",
  how: "Each press drops your coin in the hat. Reach the sum exactly, together, and never go over.",
  button: "DROP",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const spec = io.spec;
    const seen = new Map();
    const lift = new Map();

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const index = Math.min(shared.sum, spec.sums.length - 1);
        const target = spec.sums[index].target;
        const t = hold ? 0 : shared.at;
        const total = hold ? 0 : shared.total;
        const status = hold ? 0 : shared.status;
        const left = target - total;
        const my = mine ? coinOf(spec, Math.max(0, cast.findIndex((member) => member.seat === mine.seat)), t) : 0;
        const colour = status === 1 ? GOLD : status > 1 ? MISS : left === 0 ? PINE : INK;

        lane(surface, layer, { label: `SUM ${index + 1}/${spec.sums.length}`, colour: status === 0 ? GOLD : INK });
        stretch(surface, layer, { from: 0, to: Math.min(1, t / spec.deadline), colour: GOLD, alpha: 0.5 });
        cursor(surface, layer, { at: t / spec.deadline, colour: GOLD });
        sign(surface, layer, { text: status ? ENDED[status] : `${total} of ${target}`, colour, loud: status === 1, time });
        gauge(surface, layer, { value: (0.8 * total) / target, line: 0.8, colour: status > 1 ? MISS : GOLD, label: "HAT" });

        const poses = {};
        if (spec.solo) {
          spec.coins.forEach((value, i) => coin(surface, layer, { x: 400 + (i - 1) * 56, value, colour: GOLD, lit: value === coinOf(spec, 0, t) }));
        } else {
          const step = Math.min(64, 380 / cast.length);
          cast.forEach((member, j) => coin(surface, layer, {
            x: 400 + (j - (cast.length - 1) / 2) * step, value: coinOf(spec, j, t), colour: member.colour, lit: !mine || member === mine, count: hold ? 0 : member.slots.drops,
          }));
        }
        for (const member of cast) {
          const drops = hold ? 0 : member.slots.drops;
          if (drops > (seen.get(member.seat) ?? 0)) lift.set(member.seat, 0.3);
          seen.set(member.seat, drops);
          const up = Math.max(0, (lift.get(member.seat) ?? 0) - dt);
          lift.set(member.seat, up);
          poses[member.seat] = { armR: up > 0 ? 2.2 : 0.25, bob: up > 0 ? 4 : 0 };
        }

        tally.set(`${mine ? `Your coin is worth ${my}` : "The hat"} · ${spec.solo ? "your coin changes on the beat · " : ""}${hold ? 0 : shared.won} of ${spec.sums.length} sums exact`);
        if (status === 1) return { say: "Exact! Hands off the hat", poses };
        if (status > 1) return { say: status === 2 ? "Too much: the neighbour gives no change" : "Too late: the hat came up short", poses };
        if (!mine) return { say: `They fill the hat to exactly ${target}`, poses };
        if (left === 0) return { say: "Exact! Hands off: do not drop another coin", poses };
        if (spec.solo) return { key: "act", say: `Drop coins to make exactly ${target}: this one is worth ${my}`, now: !hold && my <= left, poses };
        return { key: "act", say: `Your coin is worth ${my}. Together, make exactly ${target}`, now: !hold && my <= left, poses };
      },
      unmount() {},
    };
  },
};
