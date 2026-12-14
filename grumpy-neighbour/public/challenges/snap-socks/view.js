// Snap Socks, browser half: socks hang from a washing line, a ring runs down while they hang, one word says how it went.
import { live, tally as count } from "../../kit/panel.js";
import { CREAM, DARK, GOLD, INK, PALETTE, PINE, WOOD } from "../../art/theme.js";
import { ring, sign } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const LINE = { x: 214, y: 74, w: 372 };
const RESULT = [null, { text: "SNAP!", colour: GOLD }, { text: "NOT A PAIR", colour: MISS }, { text: "MISSED IT", colour: INK }];

// One sock on a peg. A kind is pattern * 2 + one extra mark: stripes, dots or zigzags, two or three of them.
function sock(surface, layer, { x, y, kind, colour }) {
  surface.box(layer, { x: x - 4, y: LINE.y - 7, w: 8, h: 18, radius: 3, colour: WOOD });
  surface.box(layer, { x: x - 20, y, w: 40, h: 54, radius: 8, colour });
  surface.box(layer, { x: x - 20, y: y + 40, w: 58, h: 26, radius: 13, colour });
  surface.box(layer, { x: x - 22, y, w: 44, h: 11, radius: 4, colour: CREAM });
  const marks = 2 + (kind & 1);
  for (let i = 0; i < marks; i++) {
    const at = y + 15 + ((i + 0.5) * 30) / marks;
    if (kind >> 1 === 0) surface.box(layer, { x: x - 20, y: at - 3, w: 40, h: 6, colour: DARK });
    else if (kind >> 1 === 1) surface.disc(layer, { x: x + (i % 2 ? 8 : -8), y: at, r: 5, colour: DARK });
    else for (let k = 0; k < 4; k++) surface.trail(layer, { x: x - 16 + k * 8, y: at + (k % 2 ? -3 : 3) }, { x: x - 8 + k * 8, y: at + (k % 2 ? 3 : -3) }, { colour: DARK, width: 3 });
  }
}

export default {
  id: "snap-socks",
  name: "Snap Socks",
  hint: () => "Somebody has muddled every sock on my washing line.",
  how: "Socks drop onto the line. Press when two of them match. Hands off when they all differ.",
  button: "SNAP",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const { pairs, show, matches } = io.spec;
    const rule = pairs[0].socks.length > 2 ? "Press when any two socks match" : "Press when the two socks match";

    return {
      frame({ shared, cast, mine, surface, layer, hold }) {
        tally.set(count(cast, mine, (member) => `${member.slots.hits}/${matches}`));
        const index = hold ? 0 : shared.pair - 1;
        const hanging = hold || (index >= 0 && index < pairs.length && shared.cursor < show);
        const mark = hold ? 0 : (mine ?? cast[0])?.slots.mark ?? 0;

        surface.trail(layer, { x: LINE.x, y: LINE.y }, { x: LINE.x + LINE.w, y: LINE.y }, { colour: CREAM, width: 3 });
        if (hanging) {
          const pair = pairs[index];
          // The socks drop in over the first ticks.
          const drop = hold ? 0 : Math.max(0, 3 - shared.cursor) * 9;
          pair.socks.forEach((kind, i) => {
            sock(surface, layer, { x: 391 + (i - (pair.socks.length - 1) / 2) * 112, y: LINE.y + 6 - drop, kind, colour: PALETTE[pair.colour] });
          });
          if (!hold) ring(surface, layer, { x: 630, y: 112, r: 17, part: 1 - shared.cursor / show, colour: mark === 1 ? GOLD : INK });
        }

        const poses = {};
        for (const member of cast) poses[member.seat] = member.slots.mark === 1 && !hold ? { armL: 0.25, armR: 2.6, bob: 6 } : { armL: 0.25, armR: 0.25, bob: 0 };
        if (hold) {
          sign(surface, layer, { text: "MATCH?", colour: INK });
          return { say: `${rule}. Hands off when they differ`, poses };
        }
        const result = RESULT[mark];
        if (index >= pairs.length) sign(surface, layer, { text: "ALL SORTED", colour: GOLD });
        else if (index < 0) sign(surface, layer, { text: "READY…", colour: INK });
        else if (result) sign(surface, layer, result);
        else if (hanging) sign(surface, layer, { text: "MATCH?", colour: INK });
        else if (!pairs[index].match) sign(surface, layer, { text: "WELL LEFT", colour: PINE });
        if (!mine) return { say: "They press when two socks match", poses };
        return { key: "act", say: `${rule}. Hands off when they differ`, poses };
      },
      unmount() {},
    };
  },
};
