// Snowflake Fold, browser half: the cut half and the blank half on the board, the blank half's squares to tap in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { CREAM, GOLD, INK, NIGHT, WARM } from "../../art/theme.js";
import { lane, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const MID = 426;
const GAP = 14;

// Where a half's top-left corner lies on the board: shown (0) or blank (1), for a fold.
const corner = (fold, size, cell, half) => {
  const side = size * cell;
  return fold === "side" ? { x: half ? MID + GAP : MID - GAP - side, y: 140 } : { x: MID - side / 2, y: half ? 138 + side + GAP * 2 : 138 };
};

export default {
  id: "snowflake-fold",
  name: "Snowflake Fold",
  hint: () => "I cut paper snowflakes, and I cannot stand a crooked one.",
  how: "One half of the folded paper has holes. Tap the squares on the blank half to cut the mirror image.",
  button: "CUT",

  mount(io) {
    const size = io.spec.size;
    const cell = size === 3 ? 40 : 32;
    const performs = io.role === "cast";
    const tally = live("line tally");
    const fold = live("line fold");
    const grid = el("div", "snowflake-grid");
    grid.style.setProperty("--n", size);
    const buttons = Array.from({ length: size * size }, (_, i) => {
      const button = el("button", "snowflake-cell");
      button.type = "button";
      button.setAttribute("aria-label", `Square ${i + 1}`);
      button.addEventListener("click", () => { if (performs && !held) toggle(i); });
      grid.append(button);
      return button;
    });
    io.panel.replaceChildren(fold.node, ...(performs ? [grid] : []), tally.node);

    let held = true;
    let flake = -1;
    let mask = 0;
    let shownMask = -1;
    let snip = 0;
    const toggle = (i) => { mask ^= 1 << i; snip = 0.4; };

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        held = hold;
        const index = Math.min(shared.flake, io.spec.flakes.length - 1);
        const spec = io.spec.flakes[index];
        if (index !== flake) { flake = index; mask = 0; }
        const watched = mine ?? cast[0];
        const solved = Boolean(watched && (watched.slots.solved >> index) & 1);
        const cut = watched ? watched.slots.lo | (watched.slots.hi << 8) : 0;
        if (performs && !hold) { io.signal("lo", mask & 255); io.signal("hi", mask >> 8); }
        if (cut !== shownMask) {
          shownMask = cut;
          buttons.forEach((button, i) => { button.dataset.on = (cut >> i) & 1 ? "1" : "0"; });
        }
        snip = Math.max(0, snip - dt);
        fold.set(spec.fold === "side" ? "Folded left to right: flip it sideways." : "Folded top to bottom: flip it upside down.");
        tally.set(count(cast, mine, (member) => `${[0, 1, 2, 3].filter((k) => (member.slots.solved >> k) & 1).length}/${io.spec.flakes.length}`));

        const left = hold ? io.spec.span : shared.left;
        lane(surface, layer, { label: `${index + 1}/${io.spec.flakes.length}`, colour: solved ? GOLD : INK });
        stretch(surface, layer, { from: 0, to: Math.max(0.02, left / io.spec.span), colour: solved ? GOLD : WARM, alpha: 0.85 });

        const half = (which, filled, hints) => {
          const at = corner(spec.fold, size, cell, which);
          surface.box(layer, { x: at.x - 4, y: at.y - 4, w: size * cell + 8, h: size * cell + 8, radius: 8, colour: CREAM, alpha: which ? 0.95 : 1 });
          for (let i = 0; i < size * size; i++) {
            const x = at.x + (i % size) * cell;
            const y = at.y + Math.floor(i / size) * cell;
            if ((filled >> i) & 1) surface.box(layer, { x: x + 2, y: y + 2, w: cell - 4, h: cell - 4, radius: 4, colour: solved && which ? GOLD : NIGHT });
            else if ((hints >> i) & 1) surface.disc(layer, { x: x + cell / 2, y: y + cell / 2, r: 4, colour: NIGHT, alpha: 0.5 });
          }
          surface.box(layer, { x: at.x - 4, y: at.y - 4, w: size * cell + 8, h: size * cell + 8, radius: 8, colour: INK, stroke: 2, alpha: 0.6 });
        };
        half(0, spec.shown, 0);
        half(1, cut, io.spec.hints ? spec.target : 0);
        const a = corner(spec.fold, size, cell, 0);
        const side = size * cell;
        if (spec.fold === "side") surface.trail(layer, { x: MID, y: a.y - 12 }, { x: MID, y: a.y + side + 12 }, { colour: GOLD, width: 3 });
        else surface.trail(layer, { x: a.x - 14, y: a.y + side + GAP }, { x: a.x + side + 14, y: a.y + side + GAP }, { colour: GOLD, width: 3 });
        if (solved) surface.text(layer, { x: MID, y: spec.fold === "top" ? a.y + side * 1.5 + GAP * 2 : a.y + side + 28, value: "UNFOLDED!", size: 24, weight: 900, align: "center", baseline: "middle", colour: GOLD, outline: { colour: "rgba(8, 12, 28, 0.9)", width: 6 } });

        const poses = {};
        for (const member of cast) poses[member.seat] = { armL: -0.6, armR: snip > 0 ? -1.2 + Math.sin(time * 30) * 0.5 : -0.3, bob: 0 };
        if (hold) return { say: "Copy the cuts onto the blank half, flipped across the fold", poses };
        if (!performs) return { say: "They cut the mirror half", poses };
        return { say: solved ? "Perfect! Wait for the next snowflake" : "Tap squares on the blank half to match the cuts", poses };
      },
      unmount() { io.panel.replaceChildren(); },
    };
  },
};
