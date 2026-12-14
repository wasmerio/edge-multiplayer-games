// Rock the Cradle, browser half: a hanging cradle that swings once per rock, and a gauge with the last gap as its line.
import { live, tally as count } from "../../kit/panel.js";
import { CREAM, GOLD, INK, SKIN, WOOD } from "../../art/theme.js";
import { cursor, gauge, lane, laneX, LANE, mark, sign } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const HANG = { x: 548, y: 146, rope: 62, reach: 0.5 };

// Where a member's cradle is on its swing, -1 to 1: it comes to rest just as the last gap has passed.
const swing = (slots) => {
  const side = (slots.passed + slots.wakes) % 2 ? 1 : -1;
  return -side * Math.cos(Math.PI * Math.min(1, slots.since / Math.max(1, slots.line)));
};

function cradle(surface, layer, at, asleep) {
  const angle = at * HANG.reach;
  const x = HANG.x + Math.sin(angle) * HANG.rope;
  const y = HANG.y + Math.cos(angle) * HANG.rope;
  surface.trail(layer, { x: HANG.x - 34, y: HANG.y }, { x: HANG.x + 34, y: HANG.y }, { colour: WOOD, width: 6 });
  for (const side of [-1, 1]) surface.trail(layer, { x: HANG.x + side * 24, y: HANG.y }, { x: x + side * 24, y }, { colour: INK, width: 2 });
  surface.box(layer, { x: x - 30, y, w: 60, h: 24, radius: 12, colour: WOOD });
  surface.box(layer, { x: x - 30, y, w: 60, h: 24, radius: 12, colour: INK, stroke: 2, alpha: 0.8 });
  surface.box(layer, { x: x - 22, y: y - 4, w: 44, h: 12, radius: 6, colour: CREAM });
  surface.disc(layer, { x: x - 12, y: y - 5, r: 8, colour: SKIN });
  if (asleep) surface.text(layer, { x: x + 4, y: y - 22, value: "z z", size: 15, weight: 800, align: "left", baseline: "middle", colour: INK });
}

export default {
  id: "rock-the-cradle",
  name: "Rock the Cradle",
  hint: () => "Shh! She only sleeps if you rock slower and slower.",
  how: "Each tap rocks the cradle. Wait a little longer before every rock: tap just after the gauge passes its line.",
  button: "ROCK",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const { rocks, limit } = io.spec;
    const seen = [];
    let wakes = 0;
    let flash = 0;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const shown = mine ?? cast[0];
        const tick = hold ? 0 : shared.tick;
        const slots = hold || !shown ? { passed: 0, wakes: 0, since: 0, line: io.spec.first } : shown.slots;
        const asleep = slots.passed >= rocks;
        const ready = !asleep && slots.since > slots.line;
        if (slots.passed > seen.length) seen.push(tick - slots.since);
        if (slots.wakes !== wakes) { wakes = slots.wakes; flash = 0.6; }
        flash = Math.max(0, flash - dt);
        tally.set(count(cast, mine, (member) => `${member.slots.passed}/${rocks}`));

        lane(surface, layer, { label: "TIME", colour: ready ? GOLD : INK });
        for (const at of seen) surface.disc(layer, { x: laneX(at / limit), y: LANE.y + LANE.h / 2, r: 6, colour: GOLD });
        if (io.spec.marks && !asleep) mark(surface, layer, { at: (tick - slots.since + slots.line + 1) / limit, state: "todo", time: ready ? time : 0 });
        cursor(surface, layer, { at: tick / limit, colour: ready ? GOLD : INK });
        if (io.spec.gauge) {
          const scale = Math.max(io.spec.top, slots.line * 1.25);
          gauge(surface, layer, { value: asleep ? 0 : slots.since / scale, line: slots.line / scale, label: mine ? "wait" : "" });
        }
        cradle(surface, layer, hold ? -1 : swing(slots), asleep);

        const poses = {};
        for (const member of cast) {
          const lean = hold ? 0 : swing(member.slots);
          poses[member.seat] = { armL: 0.9 + lean * 0.6, armR: 0.9 - lean * 0.6, bob: Math.abs(lean) * 3 };
        }
        if (hold) return { say: "Rock the cradle: every rock slower than the last", poses };
        if (asleep) {
          sign(surface, layer, { text: "ASLEEP!", colour: GOLD });
          return { say: "She sleeps. Not a sound now", poses };
        }
        if (flash > 0) sign(surface, layer, { text: "TOO SOON!", colour: MISS });
        else if (!io.spec.gauge) sign(surface, layer, { text: "SLOWER…", colour: INK });
        else sign(surface, layer, { text: ready ? "ROCK!" : "WAIT…", colour: ready ? GOLD : INK, loud: ready && Boolean(mine), time });
        if (!mine) return { say: "They rock the cradle slower and slower", poses };
        if (!io.spec.gauge) return { key: "act", say: "Rock when the cradle has swung all the way", now: ready, poses };
        return { key: "act", say: ready ? "Rock now" : "Wait until the gauge passes its line", now: ready, poses };
      },
      unmount() {},
    };
  },
};
