// Snowman Stack, browser half: a ball swings in the lane, and the tower below grows from what lands.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, SNOW, SNOW_DEEP } from "../../art/theme.js";
import { LANE, lane, sign } from "../../kit/widgets.js";
import { MISS, baseOf, slotAt, swing } from "./rules.js";

const GROUND = 292;
const HEIGHT = 12;
const SCALE = LANE.w / 250;
const px = (unit) => LANE.x + unit * SCALE;
const MID = LANE.y + LANE.h / 2;

export default {
  id: "snowman-stack",
  name: "Snowman Stack",
  hint: () => "Build me a snowman. One ball each, and keep it straight.",
  how: "A snowball swings above the snowman. Tap to drop it when it is over the middle: only the part that lands stays.",
  button: "DROP",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const base = baseOf(io.spec);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        tally.set(count(cast, mine, (member) => `${member.slots.landed}/${member.slots.turns}`));
        const at = hold ? slotAt(io.spec, 0) : slotAt(io.spec, shared.t);

        // The tower: the base, then every ball that has landed.
        let top = base;
        const box = (lo, hi, row, colour, alpha = 1) =>
          surface.box(layer, { x: px(lo), y: GROUND - HEIGHT * (row + 1), w: (hi - lo) * SCALE, h: HEIGHT - 1, radius: 5, colour, alpha });
        box(base.lo, base.hi, 0, SNOW_DEEP);
        let row = 1;
        for (let k = 0; k < io.spec.slots.length; k++) {
          const value = shared[`b${k}`];
          if (!value || value === MISS) continue;
          const lo = value >> 8;
          top = { lo, hi: lo + (value & 255) };
          box(top.lo, top.hi, row++, SNOW);
        }
        const target = (top.lo + top.hi) / 2;

        lane(surface, layer, { label: "DROP", colour: GOLD });
        surface.trail(layer, { x: px(target), y: LANE.y }, { x: px(target), y: LANE.y + LANE.h }, { colour: INK, width: 3 });
        if (!at) {
          sign(surface, layer, { text: "TALL!", colour: GOLD });
          return { say: "The snowman is built" };
        }

        const { index, slot, local } = at;
        const who = cast[index % cast.length];
        const centre = swing(io.spec, slot, local);
        const free = (io.spec.snap * slot.speed) / 10;
        const live1 = !shared[`b${index}`];
        if (live1) {
          const w = slot.width * SCALE;
          surface.box(layer, { x: px(centre) - w / 2, y: MID - 14, w, h: 28, radius: 12, colour: who.colour ?? SNOW });
          surface.box(layer, { x: px(centre) - w / 2, y: MID - 14, w, h: 28, radius: 12, colour: INK, stroke: 2 });
          surface.box(layer, { x: px(centre) - w / 2, y: GROUND - HEIGHT * row, w, h: HEIGHT - 1, radius: 5, colour: INK, stroke: 1, alpha: 0.25 });
        }

        const turn = who === mine;
        const due = live1 && turn && local >= io.spec.lead && Math.abs(centre - target) <= free;
        if (hold) return { key: "act", say: "Tap to drop the snowball over the middle" };
        if (!live1) { sign(surface, layer, { text: "NEXT BALL", colour: INK }); return { say: "Get ready for the next ball" }; }
        if (!mine) sign(surface, layer, { text: `${who.name}'S TURN`, colour: INK });
        else sign(surface, layer, { text: turn ? "DROP!" : "WAIT", colour: turn ? GOLD : INK, loud: due, time });
        if (!turn) return { say: `${who.name} drops the next ball` };
        return { key: "act", say: "Drop it when the ball is over the middle line", now: due };
      },
      unmount() {},
    };
  },
};
