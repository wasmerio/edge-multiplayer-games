// Heave Ho, browser half: numbered posts on the lane, and one pip per performer where they pressed.
import { live } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";
import { LANE, cursor, lamps, lane, laneX, mark, sign } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const mid = LANE.y + LANE.h / 2;

export default {
  id: "heave-ho",
  name: "Heave Ho",
  hint: () => "My sleigh is stuck. It only moves if you all pull at once.",
  how: "A line sweeps past numbered posts. Press once as it passes the post, all at the same moment.",
  button: "HEAVE",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const { spec } = io;
    const total = spec.sweeps.length;
    const rule = spec.show ? "Press once when the line reaches the gold post" : "Agree on a post aloud, then all press as the line passes it";

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const mode = hold ? 0 : shared.mode;
        const index = Math.min(shared.sweep, total - 1);
        const sweep = spec.sweeps[index];
        const target = sweep.posts[sweep.lit];
        const pressed = mode === 1 && Boolean(mine?.slots.pressed);
        tally.set(`Heave ${index + 1} of ${total} · the sleigh moved ${shared.moved} of ${shared.count}`);

        lane(surface, layer, { label: mode === 1 ? "HEAVE" : "READY", colour: mode === 1 ? GOLD : INK });
        sweep.posts.forEach((post, i) => {
          const at = post / spec.span;
          const aim = !spec.show || i === sweep.lit;
          mark(surface, layer, { at, state: !aim ? "wait" : mode !== 0 && shared.cursor > post + spec.full ? "past" : "todo", time });
          surface.text(layer, { x: laneX(at), y: LANE.y - 12, value: String(i + 1), size: 15, weight: 800, align: "center", baseline: "middle", colour: aim ? GOLD : INK, outline: OUTLINE });
        });
        cursor(surface, layer, { at: mode === 0 ? 0 : shared.cursor / spec.span, colour: mode === 1 ? GOLD : INK });
        // A straight column of pips is a heave that was together.
        const gap = Math.min(8, 30 / cast.length);
        if (mode !== 0) cast.forEach((member, i) => {
          if (member.slots.pressed) surface.disc(layer, { x: laneX(member.slots.at / spec.span), y: mid + (i - (cast.length - 1) / 2) * gap, r: 5, colour: member.colour, glow: { colour: member.colour, blur: 8 } });
        });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => mode !== 0 && member.slots.pressed === 1 });

        const poses = {};
        for (const member of cast) {
          poses[member.seat] = mode !== 0 && member.slots.pressed ? { armL: 2.2, armR: 2.2, bob: 6, mouth: 0.8 } : { armL: 0.6, armR: 0.6, bob: 0 };
        }
        if (hold) return { say: rule, poses };
        if (mode !== 1) {
          const moved = shared.last >= 90;
          if (shared.count === 0) sign(surface, layer, { text: spec.show ? `POST ${sweep.lit + 1}` : "PICK A POST", colour: INK });
          else sign(surface, layer, { text: moved ? "IT MOVES!" : "STUCK!", colour: moved ? GOLD : MISS });
          return { say: mode === 2 ? (moved ? "The sleigh moves" : "Not together: the sleigh is stuck") : rule, poses };
        }
        if (!mine) {
          sign(surface, layer, { text: "HEAVE!", colour: GOLD });
          return { say: "They all heave at one post", poses };
        }
        if (pressed) {
          sign(surface, layer, { text: "HEAVED", colour: INK });
          return { say: "One heave per sweep: wait for the next one", poses };
        }
        const due = spec.show && Math.abs(shared.cursor - target) <= spec.full;
        sign(surface, layer, { text: spec.show ? (due ? "HEAVE!" : `POST ${sweep.lit + 1}`) : "TOGETHER!", colour: GOLD, loud: due, time });
        return { key: "act", say: rule, now: due, poses };
      },
      unmount() {},
    };
  },
};
