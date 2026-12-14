// Jingle Count, browser half: six turns on the lane, the number as the big word, a lamp for whose turn it is.
import { live, tally as count } from "../../kit/panel.js";
import { DARK, GOLD, INK, PINE } from "../../art/theme.js";
import { LANE, cursor, lamps, lane, laneX, mark, sign } from "../../kit/widgets.js";
import { PAGE, want } from "./rules.js";

const NTH = { 3: "third", 4: "fourth", 5: "fifth" };

export default {
  id: "jingle-count",
  name: "Jingle Count",
  hint: () => "Count my sheep. Some of them wear a bell, mind.",
  how: "Count along: tap once for each number. A bell number wants a long hold instead.",
  button: "COUNT",

  mount(io) {
    const spec = io.spec;
    const bells = [1, 2, 3].map((times) => spec.bell * times).join(", ");
    const short = `Tap each number, hold on every ${NTH[spec.bell]}${spec.sevens ? ", skip a 7" : ""}`;
    const rule = live("line", `Bell numbers are ${bells}… Tap a plain number, hold a bell number.${spec.sevens ? " A number with a 7 in it: do nothing." : ""}`);
    const tally = live("line tally");
    io.panel.replaceChildren(rule.node, tally.node);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const size = Math.max(1, cast.length);
        const tick = hold ? 0 : shared.tick;
        const turn = Math.floor(tick / spec.slot);
        const over = turn >= spec.count;
        const page = Math.floor(Math.min(turn, spec.count - 1) / PAGE) * PAGE;
        const seen = (at) => !spec.hide || at < spec.hide;
        tally.set(count(cast, mine, (member) => `${member.slots.ok} right`));

        lane(surface, layer, { label: "COUNT", colour: INK });
        for (let i = 0; i < PAGE && page + i < spec.count; i++) {
          const at = page + i;
          const x = (i + 0.5) / PAGE;
          const result = hold ? 0 : (shared.marks >> (2 * i)) & 3;
          const colour = result === 1 ? PINE : spec.gold && want(spec, at) === 2 ? GOLD : INK;
          mark(surface, layer, { at: x, state: result === 1 ? "done" : result === 2 || at < turn ? "past" : "todo", colour, time: at === turn ? time : 0 });
          surface.text(layer, { x: laneX(x), y: LANE.y + LANE.h / 2 + 1, value: seen(at) ? String(spec.first + at) : "?", size: 12, weight: 800, align: "center", baseline: "middle", colour: result === 1 ? DARK : colour });
        }
        cursor(surface, layer, { at: over ? 1 : (tick - page * spec.slot) / (PAGE * spec.slot), colour: GOLD });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => !over && cast.indexOf(member) === turn % size });

        // A pressed button rings the caroller's bell arm.
        const poses = {};
        for (const member of cast) poses[member.seat] = member.slots.down ? { armR: 2.4, bob: 3 } : { armR: 0.3 };

        if (over) {
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "The count is done", poses };
        }
        const number = seen(turn) ? String(spec.first + turn) : "?";
        const asked = want(spec, turn);
        const bell = spec.gold && asked === 2;
        if (hold) {
          sign(surface, layer, { text: number, colour: INK });
          return { say: short, poses };
        }
        const owner = cast[turn % size];
        if (!mine || owner !== mine) {
          sign(surface, layer, { text: number, colour: INK });
          return { say: mine ? `Wait: ${owner?.name ?? "someone else"} has this number` : "They tap plain numbers and hold bell numbers", poses };
        }
        const open = ((shared.marks >> (2 * (turn - page))) & 3) === 0 && !mine.slots.down;
        sign(surface, layer, { text: spec.gold ? `${number} ${bell ? "HOLD" : "TAP"}` : number, colour: bell ? GOLD : INK, loud: open, time });
        const say = !spec.gold ? short : bell ? `${number} is a bell number: hold the button` : `${number} is a plain number: tap once`;
        return { key: "act", say, now: open, poses };
      },
      unmount() {},
    };
  },
};
