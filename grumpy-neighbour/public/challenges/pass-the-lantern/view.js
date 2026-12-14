// Pass the Lantern, browser half: the lane shows whose turn it is, a row of hands shows who holds and how cold each is.
import { live } from "../../kit/panel.js";
import { GOLD, GRUMPY, INK } from "../../art/theme.js";
import { cursor, lane, ring, sign, stretch } from "../../kit/widgets.js";
import { GHOST, LEAD, turnAt } from "./rules.js";

const ICE = "#8fd3ff";
const ROW = 144;
const SOON = 24;

// One hand per performer: glowing while it holds, with a ring of frost that closes as it freezes.
function hands(surface, layer, list) {
  const step = Math.min(56, 400 / list.length);
  const from = 400 - ((list.length - 1) * step) / 2;
  list.forEach((hand, i) => {
    const x = from + i * step;
    const on = hand.hold || hand.frozen;
    surface.disc(layer, { x, y: ROW, r: hand.hold ? 12 : 9, colour: hand.frozen ? ICE : hand.colour, alpha: on ? 1 : 0.55, glow: hand.hold ? { colour: GOLD, blur: 14 } : undefined });
    if (hand.cold > 0.04) ring(surface, layer, { x, y: ROW, r: 17, part: hand.cold, colour: ICE });
  });
}

export default {
  id: "pass-the-lantern",
  name: "Pass the Lantern",
  hint: () => "Hold my lantern while I find my keys. It is cold, take turns.",
  how: "Hold the button while the lane shows your colour. Let go once the next hand has the lantern, before yours freezes.",
  button: "HOLD",

  mount(io) {
    const spec = io.spec;
    const solo = spec.turns.some((turn) => turn.who === GHOST);
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const tick = hold ? 0 : shared.tick;
        const turn = spec.turns[turnAt(spec, tick)];
        const next = spec.turns[spec.turns.indexOf(turn) + 1];
        const me = mine ? cast.findIndex((member) => member.seat === mine.seat) : -1;
        const name = (who) => (who === GHOST ? "the neighbour" : who === me ? "you" : cast[who]?.name ?? "the next one");
        const colour = (who) => (who === GHOST ? GRUMPY : cast[who]?.colour ?? INK);
        const lit = !hold && shared.lit === 1;
        tally.set(shared.all > 0 ? `Lantern lit ${Math.round((shared.good / shared.all) * 100)}% of the time` : "The frost ring closes while you hold. Let go to melt it.");

        lane(surface, layer, { label: lit ? "LIT" : "DARK", colour: lit ? GOLD : ICE });
        for (const each of spec.turns) stretch(surface, layer, { from: each.from / spec.total, to: each.to / spec.total, colour: colour(each.who), alpha: each === turn ? 1 : 0.5 });
        cursor(surface, layer, { at: tick / spec.total });
        const row = cast.map((member) => ({ colour: member.colour, hold: member.slots.hold === 1, frozen: member.slots.frozen === 1, cold: member.slots.cold / spec.freeze }));
        if (solo) row.push({ colour: "#d7dcea", hold: shared.ghost === 1, frozen: false, cold: 0 });
        hands(surface, layer, row);

        const poses = {};
        for (const member of cast) poses[member.seat] = member.slots.hold === 1 ? { armR: 2.3, bob: Math.sin(time * 4) * 2 } : { armR: 0.25 };
        const mineFirst = spec.turns[0].who === me;
        if (hold) return { say: mineFirst ? "You hold the lantern first: get ready" : "Hold the button only while the lane shows your colour", poses };
        if (me < 0) {
          sign(surface, layer, { text: lit ? "LIT" : "DARK", colour: lit ? GOLD : ICE });
          return { say: `Now ${name(turn.who)} holds the lantern`, poses };
        }

        const holding = mine.slots.hold === 1;
        const others = shared.ghost === 1 || cast.some((member, j) => j !== me && member.slots.hold === 1);
        const want = turn.who === me && tick >= turn.from - 6;
        const act = (text, tone, say, now = false) => { sign(surface, layer, { text, colour: tone, loud: now, time }); return { key: "act", say, now, poses }; };
        if (mine.slots.frozen === 1) return act("FROZEN!", ICE, "Your hand froze: let go until the frost ring melts");
        if (want && !holding) return act("TAKE IT!", GOLD, "Your turn: hold the button down", true);
        if (want) {
          const soon = next && turn.to - tick <= SOON;
          return act(soon ? "PASS IT ON" : "HOLD", GOLD, next ? soon ? `Let go once ${name(next.who)} takes it` : "Keep holding the lantern" : "Keep holding to the end");
        }
        if (holding && tick >= LEAD) {
          if (others) return act("LET GO!", ICE, `Let go: ${name(turn.who)} has the lantern`, true);
          return act("HOLD ON", GOLD, `Keep holding until ${name(turn.who)} takes it`);
        }
        if (next?.who === me && turn.to - tick <= SOON) return act("READY…", INK, "You are next: press when your colour starts");
        if (turn.who === me) return act("READY…", INK, "You hold the lantern first: get ready");
        return act("WAIT", INK, `Hands off: ${name(turn.who)} holds the lantern`);
      },
      unmount() {},
    };
  },
};
