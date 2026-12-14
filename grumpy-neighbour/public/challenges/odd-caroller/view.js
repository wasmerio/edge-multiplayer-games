// Odd Caroller, browser half: a row of snowmen, each caroller sees only their own, the neighbour's stand open.
import { el, live } from "../../kit/panel.js";
import { DARK, GOLD, INK, OUTLINE, SNOW, SNOW_SHADE } from "../../art/theme.js";
import { lane, stretch } from "../../kit/widgets.js";

const PLATE = "#3a4d80";
const COVER = "rgba(8, 12, 28, 0.72)";
const RED = "#e84a5f";
const CARROT = "#f08a3c";
const TWIG = "#a9744a";
const LATE = "#ff8a5c";
const BASE = 296;

function snowman(surface, layer, x, s, look) {
  const y = BASE - 8 * s;
  for (const side of [-1, 1]) {
    surface.trail(layer, { x: x + side * 22 * s, y: y - 36 * s }, { x: x + side * 40 * s, y: y - (look.arms ? 58 : 20) * s }, { colour: TWIG, width: 4 * s });
  }
  surface.disc(layer, { x, y: y - 26 * s, r: 26 * s, colour: SNOW });
  surface.disc(layer, { x, y: y - 64 * s, r: 17 * s, colour: SNOW });
  surface.disc(layer, { x, y: y - 26 * s, r: 26 * s, colour: SNOW_SHADE, stroke: 2 * s });
  for (const side of [-1, 1]) surface.disc(layer, { x: x + side * 6 * s, y: y - 69 * s, r: 2.4 * s, colour: DARK });
  if (look.nose) surface.disc(layer, { x, y: y - 62 * s, r: 3.4 * s, colour: DARK });
  else surface.trail(layer, { x, y: y - 62 * s }, { x: x + 15 * s, y: y - 60 * s }, { colour: CARROT, width: 5 * s });
  [-40, -27, -14].slice(0, look.buttons).forEach((dy) => surface.disc(layer, { x, y: y + dy * s, r: 3.4 * s, colour: DARK }));
  if (look.scarf) {
    surface.box(layer, { x: x - 18 * s, y: y - 53 * s, w: 36 * s, h: 9 * s, radius: 3 * s, colour: RED });
    surface.box(layer, { x: x + 6 * s, y: y - 50 * s, w: 9 * s, h: 22 * s, radius: 3 * s, colour: RED });
    if (look.scarf === 2) for (const dx of [-12, -3, 15]) surface.box(layer, { x: x + (dx - 1.5) * s, y: y - 53 * s, w: 3 * s, h: 9 * s, colour: INK });
  }
  if (look.hat) {
    surface.box(layer, { x: x - 19 * s, y: y - 83 * s, w: 38 * s, h: 5 * s, radius: 2 * s, colour: DARK });
    surface.box(layer, { x: x - 12 * s, y: y - 108 * s, w: 24 * s, h: 27 * s, radius: 2 * s, colour: DARK });
    if (look.hat === 2) surface.box(layer, { x: x - 12 * s, y: y - 91 * s, w: 24 * s, h: 6 * s, colour: RED });
  }
}

export default {
  id: "odd-caroller",
  name: "Odd Caroller",
  hint: () => "One of you is not like the others. Own up.",
  how: "Every caroller gets a snowman, and one is not like the others. Say what yours looks like: only the owner of the odd one presses.",
  button: "MINE",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(el("p", "line", "Say aloud what your snowman looks like."), tally.node);
    const { spec } = io;
    const close = spec.span - spec.reveal;

    return {
      frame({ shared, cast, mine, surface, layer, hold }) {
        const index = Math.min(shared.round, spec.rounds.length - 1);
        const round = spec.rounds[index];
        const reveal = !hold && shared.phase === 1;
        const count = Math.max(3, cast.length);
        const step = Math.min(135, 370 / (count - 1));
        const s = Math.min(1, step / 130);
        const right = spec.rounds.filter((_, i) => shared.won & (1 << i)).length;
        tally.set(`Round ${index + 1} of ${spec.rounds.length} · ${right} right`);

        const used = hold ? 0 : Math.min(1, shared.at / close);
        lane(surface, layer, { label: reveal ? "SHOW" : "LOOK", colour: reveal ? GOLD : INK });
        if (reveal) stretch(surface, layer, { from: 0, to: 1, colour: GOLD });
        else if (used > 0.01) stretch(surface, layer, { from: 0, to: used, colour: used > 0.75 ? LATE : INK, alpha: 0.85 });

        for (let i = 0; i < count; i++) {
          const x = 460 + (i - (count - 1) / 2) * step;
          const member = cast[i] ?? null;
          const own = member !== null && member === mine;
          const odd = reveal && round.odd === i;
          const open = reveal || own || !member;
          const w = Math.min(124, step - 10);
          const plate = { x: x - w / 2, y: BASE - 126 * s, w, h: 126 * s, radius: 10 };
          surface.box(layer, { ...plate, colour: open ? PLATE : COVER });
          surface.box(layer, { ...plate, colour: odd || own ? GOLD : INK, stroke: odd ? 5 : own ? 3 : 2, alpha: odd || own ? 1 : 0.5, glow: odd ? { colour: GOLD, blur: 16 } : undefined });
          if (open) snowman(surface, layer, x, s, round.odd === i ? { ...round.base, [round.key]: round.value } : round.base);
          else surface.text(layer, { x, y: BASE - 66 * s, value: "?", size: 64 * s, weight: 900, align: "center", baseline: "middle", colour: member.colour, outline: OUTLINE });
          const label = odd ? "ODD ONE" : own ? "YOURS" : member ? member.name : "Neighbour's";
          surface.text(layer, { x, y: plate.y - 7, value: label, size: count > 5 ? 11 : 14, weight: 800, align: "center", colour: odd || own ? GOLD : member ? member.colour : INK, outline: OUTLINE });
          if (member?.slots.pressed) surface.text(layer, { x, y: BASE + 6, value: "MINE!", size: count > 5 ? 11 : 15, weight: 900, align: "center", baseline: "top", colour: GOLD, outline: OUTLINE });
        }
        if (reveal && round.odd < 0) surface.text(layer, { x: 460, y: BASE + 6, value: "ALL THE SAME", size: 18, weight: 900, align: "center", baseline: "top", colour: GOLD, outline: OUTLINE });

        const poses = Object.fromEntries(cast.map((member) => [member.seat, member.slots.pressed ? { armR: 2.8, mouth: 0.9, bob: 4 } : { armR: 0.4 }]));
        if (hold) return { say: "One snowman is not like the others", poses };
        if (reveal) {
          const holder = cast[round.odd];
          return { say: holder ? (holder === mine ? "You had the odd one" : `${holder.name} had the odd one`) : "No caroller had the odd one", poses };
        }
        if (!mine) return { say: "They look for the odd snowman", poses };
        if (mine.slots.pressed) return { say: "You said the odd one is yours", poses };
        return { key: "act", say: "Press only if YOUR snowman is the odd one", poses };
      },
      unmount() {},
    };
  },
};
