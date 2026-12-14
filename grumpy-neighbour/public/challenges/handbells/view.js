// Handbells, browser half: the carol scrolls along the lane in one colour per caroller; ring on your colour at the line.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { cursor, lane, mark, sign } from "../../kit/widgets.js";

const LINE = 0.2;
const WINDOW = 100;
const GREY = "#9aa3b2";

export default {
  id: "handbells",
  name: "Handbells",
  hint: () => "A carol needs every bell in its place. Ring yours, and only yours.",
  how: "Notes scroll toward the line. Ring your bell as a note of your colour reaches it.",
  button: "RING",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);

    const seen = [];
    const rungAt = [];

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const poses = {};
        cast.forEach((member, j) => {
          const total = member.slots.hits + member.slots.extra;
          if (seen[j] !== total) { seen[j] = total; rungAt[j] = time; }
          const up = time - (rungAt[j] ?? -9) < 0.25;
          poses[j] = { armL: up ? 2.6 : 0.3, armR: up ? 2.6 : 0.3, bob: up ? 4 : 0, mouth: up ? 0.6 : 0 };
        });
        const tick = hold ? 0 : shared.tick;
        const seat = mine ? cast.indexOf(mine) : -1;
        tally.set(count(cast, mine, (member) => `${member.slots.hits}/${io.spec.notes.filter((note) => note.who === cast.indexOf(member)).length}`));

        lane(surface, layer, { label: "CAROL", colour: GOLD });
        let due = false;
        io.spec.notes.forEach((note, i) => {
          const ahead = note.t - tick;
          const at = LINE + (ahead / WINDOW) * (1 - LINE);
          if (at < -0.02 || at > 1.02) return;
          const owner = cast[note.who];
          const own = note.who === seat;
          const hidden = io.spec.level === 3 && ahead > 40;
          const colour = hidden || !owner ? GREY : owner.colour;
          if (own && Math.abs(ahead) <= io.spec.tolerance && (mine.slots.last ?? 0) < i + 1) due = true;
          if (ahead < 0) mark(surface, layer, { at, state: own && mine.slots.last === i + 1 ? "done" : "past", colour });
          else mark(surface, layer, { at, state: own ? "todo" : "shown", colour, time });
        });
        cursor(surface, layer, { at: LINE, colour: GOLD });

        if (hold) return { say: "Ring your bell when a note of your colour reaches the line" };
        if (!mine) { sign(surface, layer, { text: "LISTEN", colour: INK }); return { say: "The carollers ring their bells", poses }; }
        sign(surface, layer, { text: due ? "RING!" : "WAIT", colour: GOLD, loud: due, time });
        return { key: "act", say: "Ring when a note of your colour reaches the line", now: due, poses };
      },
      unmount() {},
    };
  },
};
