// Cocoa Pipes, browser half: the cut pipe on the board, a matching grid of tiles to tap in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";
import { flow, turn } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const CELL = 70;
const TOP = 205;
const SIDES = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]];
const COCOA = "#b9672f";

export default {
  id: "cocoa-pipes",
  name: "Cocoa Pipes",
  hint: () => "My cocoa pipes froze all crooked. Turn them straight.",
  how: "Tap a tile to turn it a quarter. Join the pipe so cocoa flows from the urn to every mug.",
  button: "TURN",

  mount(io) {
    const { cols, rows } = io.spec;
    const performs = io.role === "cast";
    const tally = live("line tally");
    const grid = el("div", "cocoa-grid");
    grid.style.setProperty("--cols", cols);
    let taps = 0;
    let tile = 0;
    let held = true;
    const buttons = io.spec.start.map((_, i) => {
      const button = el("button", "cocoa-tile", String(i + 1));
      button.type = "button";
      button.disabled = !performs;
      button.addEventListener("click", () => {
        if (held) return;
        tile = i + 1;
        taps += 1;
      });
      grid.append(button);
      return button;
    });
    io.panel.replaceChildren(grid, tally.node);
    const x0 = 400 - (cols * CELL) / 2;
    const at = (i) => ({ x: x0 + (i % cols) * CELL + CELL / 2, y: TOP + Math.floor(i / cols) * CELL + CELL / 2 });

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        held = hold;
        buttons.forEach((button) => { button.disabled = !performs || hold; });
        if (performs && !hold) {
          io.signal("tile", tile);
          io.signal("count", taps ? ((taps - 1) % 255) + 1 : 0);
        }
        const rot = io.spec.start.map((_, i) => ((i < 8 ? shared.rotA >> (i * 2) : shared.rotB >> ((i - 8) * 2)) & 3));
        const now = flow(io.spec, rot);
        const wetCount = now.wet.filter(Boolean).length;
        const done = now.mugs.length > 0 && now.mugs.every(Boolean);
        tally.set(count(cast, mine, (member) => `${member.slots.turns} turns`));

        lane(surface, layer, { label: "MUGS", colour: done ? GOLD : INK });
        stretch(surface, layer, { from: 0, to: Math.max(0.02, now.mugs.filter(Boolean).length / now.mugs.length), colour: GOLD, alpha: 0.85 });

        // The urn, the tiles, then the mugs.
        const urn = at(io.spec.urn * cols);
        surface.box(layer, { x: urn.x - CELL / 2 - 34, y: urn.y - 18, w: 30, h: 36, radius: 8, colour: COCOA });
        surface.trail(layer, { x: urn.x - CELL / 2 - 4, y: urn.y }, { x: urn.x - CELL / 2, y: urn.y }, { colour: now.wet[io.spec.urn * cols] ? COCOA : INK, width: 12 });
        now.masks.forEach((mask, i) => {
          const c = at(i);
          surface.box(layer, { x: c.x - CELL / 2 + 2, y: c.y - CELL / 2 + 2, w: CELL - 4, h: CELL - 4, radius: 8, colour: "rgba(8, 12, 28, 0.92)" });
          surface.text(layer, { x: c.x - CELL / 2 + 11, y: c.y - CELL / 2 + 11, value: String(i + 1), size: 15, weight: 800, align: "center", baseline: "middle", colour: GOLD });
          for (const [side, dx, dy] of SIDES) {
            if (mask & side) surface.trail(layer, c, { x: c.x + (dx * CELL) / 2, y: c.y + (dy * CELL) / 2 }, { colour: now.wet[i] ? COCOA : INK, width: 12 });
          }
          surface.disc(layer, { x: c.x, y: c.y, r: 7, colour: now.wet[i] ? COCOA : INK, alpha: 0.9 });
          if (now.wet[i]) surface.disc(layer, { x: c.x, y: c.y, r: 12, colour: GOLD, alpha: 0.18 });
        });
        io.spec.mugs.forEach((row, k) => {
          const c = at(row * cols + cols - 1);
          const full = now.mugs[k];
          surface.trail(layer, { x: c.x + CELL / 2, y: c.y }, { x: c.x + CELL / 2 + 6, y: c.y }, { colour: full ? COCOA : INK, width: 12 });
          surface.box(layer, { x: c.x + CELL / 2 + 6, y: c.y - 16, w: 28, h: 32, radius: 8, colour: full ? COCOA : WARM, alpha: full ? 1 : 0.55, glow: full ? { colour: GOLD, blur: 14 } : undefined });
        });

        const poses = {};
        for (const member of cast) poses[member.seat] = { armL: Math.sin(time * 4 + member.seat) * 0.4 - 0.6, armR: -0.6 - ((member.slots.turns % 2) * 0.5), bob: 0 };
        if (hold) return { say: "Tap the tiles to join the pipe from the urn to the mugs", poses };
        if (done) {
          sign(surface, layer, { text: "COCOA!", colour: GOLD, loud: true, time });
          return { say: "Cocoa reaches every mug", poses };
        }
        return { say: "Tap a tile to turn it, until cocoa reaches every mug", poses };
      },
      unmount() {},
    };
  },
};
