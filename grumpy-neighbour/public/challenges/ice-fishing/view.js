// Ice Fishing, browser half: the lane is the wait for the dip; the sign says WAIT until it says PULL.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { lane, mark, sign, stretch } from "../../kit/widgets.js";
import { NIBBLE, fishAt } from "./rules.js";

const MISS = "#ff8a5c";

export default {
  id: "ice-fishing",
  name: "Ice Fishing",
  hint: () => "The fish in my pond bite when you least expect it.",
  how: "Wait while the sign says WAIT. When it says PULL, press at once. A press too early scares the fish.",
  button: "PULL",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const spec = io.spec;
        const tick = hold ? 0 : shared.tick;
        const fish = spec.fish[fishAt(spec, tick)];
        const length = fish.dip - fish.from;
        const member = mine ?? cast[0];
        const now = member?.slots.now ?? 0;
        const part = Math.min(1, (tick - fish.from) / length);
        const biting = tick >= fish.dip && tick <= fish.dip + spec.late;
        const nibbling = fish.nibbles.some((at) => tick >= at && tick < at + NIBBLE);
        tally.set(count(cast, mine, (each) => `${each.slots.points}%`));

        lane(surface, layer, { label: "FLOAT", colour: biting ? GOLD : INK });
        stretch(surface, layer, { from: 0, to: part, colour: biting ? GOLD : WARM, alpha: 0.8 });
        mark(surface, layer, { at: 1, state: biting ? "done" : "todo", colour: GOLD, time });
        const bob = biting ? 22 : nibbling ? 8 : Math.sin(time * 2) * 2;
        surface.disc(layer, { x: 400, y: 232 + bob, r: 12, colour: MISS });
        surface.trail(layer, { x: 400, y: 150 }, { x: 400, y: 232 + bob }, { colour: INK, width: 2 });

        const poses = {};
        for (const each of cast) {
          const got = each.slots.now;
          poses[each.seat] = got === 1 ? { armL: 2.4, armR: 2.4, mouth: 0.8, bob: Math.abs(Math.sin(time * 12)) * 5 }
            : got === 2 ? { armL: 0.1, armR: 0.1, mouth: 1 }
              : { armL: 0.6, armR: 0.6 + (nibbling ? 0.2 : 0) };
        }

        if (hold) {
          sign(surface, layer, { text: "WAIT", colour: INK });
          return { say: "Wait for the float to dip", poses };
        }
        if (now === 1) {
          sign(surface, layer, { text: "CAUGHT!", colour: GOLD });
          return { say: "Nice catch: wait for the next fish", poses };
        }
        if (now === 2) {
          sign(surface, layer, { text: "SCARED!", colour: MISS });
          return { say: "Too early: that fish swam off", poses };
        }
        if (biting) {
          sign(surface, layer, { text: "PULL!", colour: GOLD, loud: Boolean(mine), time });
          return { key: "act", say: "Pull now", now: true, poses };
        }
        sign(surface, layer, { text: "WAIT", colour: INK });
        return { key: "act", say: "Wait until the sign says PULL", poses };
      },
      unmount() {},
    };
  },
};
