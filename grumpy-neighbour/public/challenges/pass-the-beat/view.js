// Pass the Beat, browser half: beats flow along the lane to the line, each in the colour of whose turn it is.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, GRUMPY, INK, OUTLINE } from "../../art/theme.js";
import { LANE, cursor, lamps, lane, laneX, mark, sign } from "../../kit/widgets.js";
import { CLOCK } from "./rules.js";

// Where on the lane "now" is, and how many beats ahead the lane shows.
const NOW = 0.25;
const AHEAD = 4;
const MID = LANE.y + LANE.h / 2;

export default {
  id: "pass-the-beat",
  name: "Pass the Beat",
  hint: () => "My clock has stopped. Keep it ticking, one tick each.",
  how: "The clock ticks, then stops. Keep its beat going: one tap each, in turn, at the same speed.",
  button: "TICK",

  mount(io) {
    const spec = io.spec;
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const turns = (place) => spec.order.filter((seat) => seat === place).length;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const beat = hold ? 0 : shared.beat;
        const tick = hold ? 0 : shared.tick;
        const due = hold ? spec.start : shared.due;
        const at = (when) => NOW + (when - tick) / (spec.interval * AHEAD);
        const me = mine ? mine.place : -2;
        const seat = spec.order[beat];
        const dark = beat >= spec.lit;
        tally.set(count(cast, mine, (member) => `${member.slots.hits}/${turns(member.place)}`));

        lane(surface, layer, { label: "BEAT", colour: GOLD });
        for (let t = spec.first; t < spec.start; t += spec.interval) {
          if (at(t) > 0.03 && at(t) <= 1) mark(surface, layer, { at: at(t), state: t <= tick ? "wait" : "shown", colour: INK });
        }
        for (let k = beat; k < spec.total; k++) {
          const x = at(due + (k - beat) * spec.interval);
          if (x > 1) break;
          const who = spec.order[k];
          const ring = at(due + (k - beat - 0.5) * spec.interval);
          if (spec.bell && k === spec.bell && ring > 0.03) {
            surface.trail(layer, { x: laneX(ring), y: LANE.y + 4 }, { x: laneX(ring), y: LANE.y + LANE.h - 4 }, { colour: GOLD, width: 3 });
            surface.text(layer, { x: laneX(ring), y: LANE.y - 11, value: "BELL", size: 13, weight: 800, align: "center", baseline: "middle", colour: GOLD, outline: OUTLINE });
          }
          if (k >= spec.lit) mark(surface, layer, { at: x, state: "shown", colour: GRUMPY });
          else if (who === CLOCK) mark(surface, layer, { at: x, state: "shown", colour: INK });
          else {
            mark(surface, layer, { at: x, state: who === me ? "done" : "shown", colour: cast[who]?.colour ?? INK });
            if (who === me) surface.disc(layer, { x: laneX(x), y: MID, r: 18, colour: INK, stroke: 3 });
          }
        }
        cursor(surface, layer, { at: NOW, colour: GOLD });
        lamps(surface, layer, { cast, lit: (member) => !hold && !dark && member.place === seat });

        if (hold) return { say: "Listen to the clock, then keep its beat going" };
        if (beat >= spec.total) {
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "The clock is ticking again" };
        }
        if (tick <= spec.start - spec.interval) {
          sign(surface, layer, { text: "LISTEN", colour: INK });
          return { say: "Listen: this is how fast the clock ticks" };
        }
        if (dark) {
          const turned = spec.bell > 0 && beat >= spec.bell - 1 && beat <= spec.bell + 1;
          sign(surface, layer, { text: turned ? "OTHER WAY!" : "LAMPS OUT", colour: turned ? GOLD : GRUMPY });
          if (!mine) return { say: "They keep the beat going in the dark" };
          return { key: "act", say: turned ? "The bell turns the round: it goes back the way it came" : "No lamps now: tap when it is your turn" };
        }
        const close = Math.abs(due - tick) <= spec.margin;
        const poses = cast[seat] ? { [cast[seat].seat]: { armR: 2.4 } } : undefined;
        if (seat === me) {
          sign(surface, layer, { text: "TAP!", colour: GOLD, loud: close, time });
          return { key: "act", say: "Tap when your dot reaches the line", now: close, poses };
        }
        sign(surface, layer, { text: seat === CLOCK ? "CLOCK" : mine ? "WAIT" : "THEIR TURN", colour: INK });
        if (!mine) return { say: "They pass the beat round, one tap each", poses };
        return { key: "act", say: "Tap when your dot reaches the line", poses };
      },
      unmount() {},
    };
  },
};
