// Last Snowball, browser half: the pile lies on the lane in fours, a ring closes on the turn.
import { REPLY_AT, TURN } from "./rules.js";
import { live } from "../../kit/panel.js";
import { GOLD, GRUMPY, INK, SNOW } from "../../art/theme.js";
import { LANE, lane, ring, sign } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const SPACE = 10;

export default {
  id: "last-snowball",
  name: "Last Snowball",
  hint: () => "A little game. Whoever takes the last snowball wins. I never lose.",
  how: "Take 1, 2 or 3 snowballs: one press for each. Then the neighbour takes. Whoever takes the last one wins.",
  button: "TAKE",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const total = io.spec.pile;
    const step = Math.min(30, (372 - Math.floor((total - 1) / 4) * SPACE) / Math.max(1, total - 1));
    const width = (total - 1) * step + Math.floor((total - 1) / 4) * SPACE;
    // Counted in fours from the right end, so the odd ones out lie apart on the left.
    const xOf = (i) => 400 + width / 2 - (total - 1 - i) * step - Math.floor((total - 1 - i) / 4) * SPACE;
    const r = Math.min(12, step / 2 - 1.5);
    const y = LANE.y + LANE.h / 2;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const shown = mine ?? cast[0];
        const slots = shown?.slots ?? { pile: total, count: 0, reply: 0, result: 0, greedy: 0 };
        const phase = hold ? 0 : shared.phase;
        const pile = hold ? total : slots.pile;
        const gone = total - pile;
        const taking = phase === 1 && !slots.result ? slots.count : 0;
        const leaving = phase === 2 && !slots.result && shared.cursor < REPLY_AT ? slots.reply : 0;
        const who = mine ? "You" : shown?.name ?? "They";

        lane(surface, layer, { label: "PILE", colour: phase === 1 ? GOLD : INK });
        for (let i = 0; i < total; i++) {
          const x = xOf(i);
          if (i < gone) surface.disc(layer, { x, y, r: 3, colour: INK, alpha: 0.3 });
          else if (i < gone + taking) surface.disc(layer, { x, y, r, colour: GOLD, glow: { colour: GOLD, blur: 12 } });
          else if (i < gone + leaving) surface.disc(layer, { x, y, r: r + Math.sin(time * 14), colour: GRUMPY });
          else surface.disc(layer, { x, y, r, colour: SNOW });
        }
        if (phase === 1 && !slots.result) ring(surface, layer, { x: 640, y, r: 17, part: 1 - shared.cursor / TURN, colour: GOLD });
        tally.set(`${pile - taking} left${taking ? ` · ${who} take${mine ? "" : "s"} ${taking}` : ""}`);

        const poses = {};
        for (const member of cast) {
          const lifts = !hold && shared.phase === 1 && !member.slots.result ? member.slots.count : 0;
          poses[member.seat] = lifts ? { armR: 0.9 + lifts * 0.5, bob: lifts * 1.5 } : {};
        }

        if (hold) return { say: "Take 1, 2 or 3 snowballs: one press for each", poses };
        if (slots.result) {
          const won = slots.result === 1;
          sign(surface, layer, { text: won ? `${who.toUpperCase()} WIN${mine ? "" : "S"}!` : slots.result === 3 ? "TOO SLOW" : "NEIGHBOUR WINS", colour: won ? GOLD : MISS });
          return { say: won ? `${who} took the last snowball` : slots.result === 3 ? "Nobody took a snowball: the neighbour wins" : "The neighbour took the last snowball", poses };
        }
        if (phase === 0) {
          sign(surface, layer, { text: "READY…", colour: INK });
          return { say: "Whoever takes the last snowball wins", poses };
        }
        if (phase === 2) {
          sign(surface, layer, { text: slots.reply ? `NEIGHBOUR: ${slots.reply}` : "…", colour: INK });
          return { say: slots.reply ? `The neighbour takes ${slots.reply}. Think about your next turn` : "The neighbour thinks", poses };
        }
        if (!mine) {
          sign(surface, layer, { text: taking ? `TAKES ${taking}` : "THEIR TURN", colour: GOLD });
          return { say: `${who} takes 1, 2 or 3 snowballs`, poses };
        }
        if (slots.greedy) {
          sign(surface, layer, { text: "3 AT MOST!", colour: MISS });
          return { say: "Three is the most you may take in one turn", poses };
        }
        sign(surface, layer, { text: taking ? `TAKING ${taking}` : "TAKE 1, 2 OR 3", colour: GOLD, loud: !taking, time });
        return { key: "act", say: taking ? "Press again to take one more, or wait for the ring" : "Press once for each snowball you take, before the ring closes", now: !taking, poses };
      },
      unmount() {},
    };
  },
};
