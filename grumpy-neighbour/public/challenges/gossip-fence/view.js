// Gossip Fence, browser half: the lane is the gate closing, the board shows somebody else's order to pass on.
import { words } from "./rules.js";
import { chips, live, tally as count } from "../../kit/panel.js";
import { DISPLAY, GOLD, INK, OUTLINE } from "../../art/theme.js";
import { cursor, lamps, lane, sign, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const short = (name) => String(name ?? "").toUpperCase().slice(0, 10);

function line(surface, layer, { y, value, colour = INK, size = 20 }) {
  surface.text(layer, { x: 426, y, value, size, weight: 900, family: DISPLAY, align: "center", baseline: "middle", colour, outline: OUTLINE });
}

export default {
  id: "gossip-fence",
  name: "Gossip Fence",
  hint: () => "I told your friend what you must do. Did they pass it on?",
  how: "You see a friend's order, never your own: say it to them out loud. Do your own order on the button before the gate shuts.",
  button: "RING",

  mount(io) {
    const tally = live("line tally");
    const list = live("line");
    io.panel.replaceChildren(tally.node, list.node);
    const rounds = io.spec.rounds;
    let listed = -1;
    let all = null;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const index = Math.min(shared.round ?? 0, rounds.length - 1);
        const round = rounds[index];
        const at = hold ? 0 : shared.cursor ?? 0;
        const shut = !hold && at >= io.spec.span;
        const solo = cast.length <= 1;
        const me = mine ? cast.findIndex((member) => member.seat === mine.seat) : -1;
        const order = (j) => words(round.orders[j % round.orders.length]);
        tally.set(count(cast, mine, (member) => `${member.slots.done}/${rounds.length}`));
        list.set(`Order ${index + 1} of ${rounds.length}`);
        // Watchers of a party see every order, so they can shout along.
        if (!mine && !solo && listed !== index) {
          listed = index;
          all?.remove();
          all = chips(cast.map((member, j) => ({ text: `${member.name}: ${order(j)}`, colour: member.colour })));
          io.panel.append(all);
        }

        lane(surface, layer, { label: shut ? "SHUT" : "GATE", colour: shut ? INK : GOLD });
        stretch(surface, layer, { from: 0, to: Math.min(1, at / io.spec.span), colour: GOLD, alpha: shut ? 0.4 : 0.85 });
        cursor(surface, layer, { at: Math.min(1, at / io.spec.span), colour: shut ? INK : GOLD });
        if (!solo) lamps(surface, layer, { cast, lit: (member) => member.slots.last === 1 });

        const poses = {};
        for (const member of cast) {
          poses[member.seat] = member.slots.held > 0
            ? { armR: 2.4, armL: 0.25, bob: 2 }
            : { armL: 0.25, armR: 0.25, mouth: shut ? 0 : 0.5 + Math.sin(time * 9 + member.seat) * 0.4 };
        }

        if (shut) {
          const result = (mine ?? cast[0])?.slots.last ?? 0;
          sign(surface, layer, { text: result === 1 ? "WELL DONE!" : result === 2 ? "GATE SHUT!" : "GATE SHUT", colour: result === 2 ? MISS : GOLD });
          return { say: result === 2 ? "That was not the order. A new one comes" : "The gate is shut. A new order comes", poses };
        }

        if (solo) {
          const own = { name: short((mine ?? cast[0])?.name ?? "You"), text: order(0) };
          const rows = round.decoys.map((decoy) => ({ name: short(decoy.name), text: words(decoy.order) }));
          rows.splice(round.slot, 0, own);
          rows.forEach((row, i) => line(surface, layer, { y: 158 + i * 34, value: `${row.name}: ${row.text}`, colour: row === own ? GOLD : INK }));
          if (!mine) return { say: `${own.name} finds their own order`, poses };
          const due = round.orders[0].hold === 1 && at >= io.spec.span - 40;
          if (hold) return { say: "Find your name. That order is yours", poses };
          return { key: "act", say: `Find ${own.name}: do that order before the gate shuts`, now: due, poses };
        }

        if (!mine) {
          sign(surface, layer, { text: "PASS IT ON!", colour: INK });
          return { say: "They tell each other what to do", poses };
        }
        const friend = cast[(me + 1) % cast.length];
        const text = order((me + 1) % cast.length);
        line(surface, layer, { y: 180, value: `TELL ${short(friend.name)}:`, colour: friend.colour, size: 22 });
        line(surface, layer, { y: 216, value: text, colour: GOLD, size: text.length > 16 ? 28 : 36 });
        if (hold) return { say: "Say your friend's order out loud. Listen for yours", poses };
        return { key: "act", say: `Tell ${friend.name}: ${text}. Then do what you are told`, poses };
      },
      unmount() { all?.remove(); },
    };
  },
};
