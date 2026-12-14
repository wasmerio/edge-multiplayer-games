// Two Gifts Ago, browser half: one gift at a time in the middle of the board, a lamp per performer for hit or slip.
import { GAP, locate, repeats } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PALETTE, PINE } from "../../art/theme.js";
import { cursor, lane, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const PAPER = [PALETTE[0], PALETTE[1], PALETTE[3], PALETTE[4]];
const SHADE = "rgba(8, 12, 28, 0.72)";

// One wrapped gift; the kind is told by its ribbon, and below level 3 by its paper too.
function gift(surface, layer, { x, y, size, kind, alike, alpha = 1 }) {
  const half = size / 2;
  const band = size * 0.16;
  const line = { colour: GOLD, width: band, alpha };
  surface.box(layer, { x: x - half - 5, y: y - half - 5, w: size + 10, h: size + 10, radius: 12, colour: SHADE, alpha });
  surface.box(layer, { x: x - half, y: y - half, w: size, h: size, radius: 7, colour: alike ? PAPER[0] : PAPER[kind], alpha });
  if (kind === 0) {
    surface.trail(layer, { x, y: y - half }, { x, y: y + half }, line);
    surface.trail(layer, { x: x - half, y }, { x: x + half, y }, line);
  } else if (kind === 1) {
    surface.trail(layer, { x: x - half + 6, y: y - half + 6 }, { x: x + half - 6, y: y + half - 6 }, line);
    surface.trail(layer, { x: x + half - 6, y: y - half + 6 }, { x: x - half + 6, y: y + half - 6 }, line);
  } else if (kind === 2) {
    surface.disc(layer, { x, y, r: size * 0.27, colour: GOLD, stroke: band * 0.8, alpha });
  } else {
    surface.trail(layer, { x: x - half, y: y - size * 0.2 }, { x: x + half, y: y - size * 0.2 }, line);
    surface.trail(layer, { x: x - half, y: y + size * 0.2 }, { x: x + half, y: y + size * 0.2 }, line);
  }
}

export default {
  id: "two-gifts-ago",
  name: "Two Gifts Ago",
  hint: () => "I am sure I have unwrapped this one before.",
  how: "Gifts come one at a time. Press when a gift is the same as the one two before it.",
  button: "SAME",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const { spec } = io;
    const label = (y, value, colour, size = 15) => ({ x: 400, y, value, size, weight: 800, align: "center", baseline: "middle", colour, outline: OUTLINE });

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const { index, at } = locate(spec, hold ? 0 : shared.clock);
        const gifts = spec.kinds.length;
        const shown = Math.max(0, Math.min(index, gifts - 1));
        tally.set(count(cast, mine, (member) => `${member.slots.hits}/${spec.total} found${member.slots.slips ? `, ${member.slots.slips} wrong` : ""}`));

        lane(surface, layer, { label: "GIFTS", colour: INK });
        if (index >= 0) stretch(surface, layer, { from: 0, to: Math.min(gifts, index + 1) / gifts, colour: GOLD, alpha: 0.7 });
        cursor(surface, layer, { at: Math.min(gifts, Math.max(0, index) + at / spec.span) / gifts });
        surface.text(layer, label(144, index < 0 || hold ? "First gift coming…" : index >= gifts ? "All unwrapped" : `Gift ${shown + 1} of ${gifts}`, INK));

        const open = !hold && index >= 0 && index < gifts && at < spec.span - GAP;
        if (open) gift(surface, layer, { x: 400, y: 206 - Math.max(0, 4 - at) * 3, size: 78, kind: spec.kinds[index], alike: spec.alike });
        if (spec.ghost && open && index >= 2) {
          gift(surface, layer, { x: 266, y: 212, size: 40, kind: spec.kinds[index - 2], alike: spec.alike, alpha: 0.75 });
          surface.text(layer, { ...label(250, "two ago", INK, 13), x: 266 });
        }

        // One lamp per performer: teal for a hit on this gift, orange for a slip.
        const step = Math.min(44, 400 / Math.max(1, cast.length));
        const poses = {};
        cast.forEach((member, i) => {
          const mark = member.slots.mark;
          const colour = mark === 1 ? PINE : mark === 2 ? MISS : member.colour;
          surface.disc(layer, { x: 400 - ((cast.length - 1) * step) / 2 + i * step, y: 290, r: mark ? 11 : 7, colour, alpha: mark ? 1 : 0.45, glow: mark ? { colour, blur: 12 } : undefined });
          poses[member.seat] = mark === 1 ? { armR: 2.4, bob: 6, mouth: 0.8 } : mark === 2 ? { armL: 0.9, armR: 0.9, bob: 0 } : { armR: 0.25 + Math.sin(time * 3 + member.seat) * 0.1 };
        });
        const mark = (mine ?? cast[0])?.slots.mark ?? 0;
        if (mark) surface.text(layer, label(268, mark === 1 ? "SAME! YES" : "NOT THE SAME", mark === 1 ? PINE : MISS, 17));

        if (hold) return { say: "Remember each gift: press when one comes back", poses };
        if (index >= gifts) return { say: "That was the last gift", poses };
        if (!mine) return { say: "They press when a gift matches the one two before", poses };
        if (index < 2) return { say: "Remember these two gifts", poses };
        const due = spec.ghost && open && repeats(spec, index) && mark === 0;
        return { key: "act", say: spec.ghost ? "Press if the big gift matches the small one" : "Press if it matches the gift two before", now: due, poses };
      },
      unmount() {},
    };
  },
};
