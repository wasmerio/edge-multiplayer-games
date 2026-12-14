// Even Lights, browser half: the lane is the string, each tap leaves a bulb on it, and the lit string shows how even it is.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, PALETTE, WARM } from "../../art/theme.js";
import { LANE, cursor, lane, laneX, mark, sign } from "../../kit/widgets.js";

const FAINT = "rgba(244, 241, 232, 0.28)";

export default {
  id: "even-lights",
  name: "Even Lights",
  hint: () => "Look at those lights. All bunched up at one end!",
  how: "A line crosses the string once. Tap to hang each light, so they end up evenly spaced.",
  button: "HANG",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    // The bulbs each performer has hung on the string now crossed, gathered from their count and last place.
    const hung = new Map();

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const index = Math.min(shared.string, io.spec.strings.length - 1);
        const string = io.spec.strings[index];
        const lights = string.places.length;
        const phase = hold ? 0 : shared.phase;
        const poses = {};
        for (const member of cast) {
          let row = hung.get(member.seat);
          if (!row || row.string !== index || member.slots.count < row.count) hung.set(member.seat, row = { string: index, count: 0, bulbs: [], tapped: -1 });
          if (!hold && member.slots.count > row.count) { row.count = member.slots.count; row.bulbs.push(member.slots.last); row.tapped = time; }
          poses[member.seat] = time - row.tapped < 0.25 ? { armR: 2.4, armL: 0.25, bob: 4 } : { armR: 0.6, armL: 0.25 };
        }
        const shown = mine ?? cast[0];
        const row = shown ? hung.get(shown.seat) : null;
        const lit = phase >= 2;
        tally.set(count(cast, mine, (member) => `${member.slots.total}%`));

        lane(surface, layer, { label: lit ? "LIT" : "STRING", colour: lit ? GOLD : INK });
        // The equal parts and the middle of each: always in the practice, and on every lit string.
        if (io.spec.rings || lit) {
          for (let k = 1; k < lights; k++) {
            const x = laneX(k / lights);
            surface.trail(layer, { x, y: LANE.y + 5 }, { x, y: LANE.y + LANE.h - 5 }, { colour: FAINT, width: 2 });
          }
          for (const spot of string.places) mark(surface, layer, { at: spot / string.span, state: "past", colour: INK });
        }
        (row?.bulbs ?? []).forEach((bulb, i) => {
          mark(surface, layer, { at: bulb / string.span, state: lit ? "done" : "shown", colour: PALETTE[i % PALETTE.length] });
        });
        if (!lit) cursor(surface, layer, { at: phase === 1 ? shared.cursor / string.span : 0, colour: GOLD });

        const evenly = `${lights} lights, evenly spaced`;
        if (hold) {
          sign(surface, layer, { text: `${lights} LIGHTS`, colour: INK });
          return { say: `Tap ${lights} times as the line crosses: ${evenly}`, poses };
        }
        if (phase === 0) {
          sign(surface, layer, { text: `${lights} LIGHTS`, colour: GOLD, loud: true, time });
          return { say: `Get ready: ${evenly}`, poses };
        }
        if (lit) {
          const grade = shown?.slots.grade ?? 0;
          sign(surface, layer, { text: grade >= 90 ? "EVEN!" : grade >= 50 ? "NEARLY" : "BUNCHED", colour: grade >= 90 ? GOLD : grade >= 50 ? WARM : INK });
          return { say: "The rings show where the lights belong", poses };
        }
        const left = lights - (row?.count ?? 0);
        sign(surface, layer, { text: left > 0 ? `${left} MORE` : left === 0 ? "ALL HUNG" : "TOO MANY", colour: left < 0 ? INK : GOLD });
        if (!mine) return { say: `They hang ${evenly}`, poses };
        const due = io.spec.rings && string.places.some((spot) => Math.abs(spot - shared.cursor) <= io.spec.tolerance / 2);
        return { key: "act", say: `Tap to hang a light: ${evenly}`, now: due, poses };
      },
      unmount() {},
    };
  },
};
