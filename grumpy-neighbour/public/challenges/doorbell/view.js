// Doorbell, browser half: the lane shows the neighbour's knocks, then the same lane is knocked back.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { cursor, lane, mark, sign } from "../../kit/widgets.js";

export default {
  id: "doorbell",
  name: "Doorbell",
  hint: () => "I only open for people who can keep a beat.",
  how: "The neighbour knocks a rhythm. Then you knock the same rhythm back.",
  button: "KNOCK",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const total = io.spec.phrases.reduce((sum, each) => sum + each.knocks.length, 0);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const phrase = io.spec.phrases[Math.min(shared.phrase, io.spec.phrases.length - 1)];
        const listening = hold || shared.mode === 0;
        // Whose answers the lane shows: this player's when they perform, else the first performer's.
        const mask = (mine ?? cast[0])?.slots.mask ?? 0;
        tally.set(count(cast, mine, (member) => `${member.slots.hits}/${total}`));

        lane(surface, layer, { label: listening ? "LISTEN" : "KNOCK", colour: listening ? INK : GOLD });
        let due = false;
        phrase.knocks.forEach((knock, i) => {
          const at = knock / phrase.span;
          if (listening) { mark(surface, layer, { at, state: !hold && shared.cursor >= knock ? "shown" : "wait", colour: WARM }); return; }
          const hit = (mask & (1 << i)) !== 0;
          const gap = knock - shared.cursor;
          if (!hit && Math.abs(gap) <= io.spec.tolerance) due = true;
          mark(surface, layer, { at, state: hit ? "done" : gap < -io.spec.tolerance ? "past" : "todo", time });
        });
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / Math.max(1, phrase.span), colour: listening ? INK : GOLD });

        if (hold) return { say: "The neighbour knocks first: listen" };
        if (listening) {
          sign(surface, layer, { text: "LISTEN", colour: INK });
          return { say: "Listen: each dot is one knock" };
        }
        sign(surface, layer, { text: mine ? "KNOCK!" : "THEIR TURN", colour: GOLD, loud: due && Boolean(mine), time });
        return { key: "act", say: "Knock when the line reaches a circle", now: due };
      },
      unmount() {},
    };
  },
};
