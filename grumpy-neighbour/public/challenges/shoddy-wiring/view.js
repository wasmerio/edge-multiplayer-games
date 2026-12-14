// Shoddy Wiring, browser half: the string of bulbs on the board, the same bulbs as round buttons in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, NIGHT, OUTLINE } from "../../art/theme.js";
import { lane, mark, sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const COLOURS = ["#ffd45c", "#ff6b6b", "#5cd6a0", "#6bb7ff", "#ff9de1"];
const WIRE = "#4c6a58";
const DARK = "#1a2238";

// Where each bulb hangs on the board: one row across it, or a small grid in its middle.
function places(spec) {
  const grid = spec.rows > 1;
  const step = grid ? 46 : 62;
  return spec.masks.map((_, i) => {
    const col = i % spec.cols;
    const row = (i - col) / spec.cols;
    return { x: 400 + (col - (spec.cols - 1) / 2) * step, y: grid ? 160 + row * step : 252, r: grid ? 16 : 19 };
  });
}

export default {
  id: "shoddy-wiring",
  name: "Shoddy Wiring",
  hint: () => "Touch one bulb and its neighbours change too. Shoddy wiring.",
  how: "Tap a bulb and it flips, and so do the bulbs next to it. Light them all in as few taps as you can.",
  button: "TAP BULBS",

  mount(io) {
    const { spec } = io;
    const performs = io.role === "cast";
    const grid = spec.rows > 1;
    const spots = places(spec);
    const tally = live("line tally");
    const row = el("div", "shoddy-wiring-bulbs");
    row.style.setProperty("--cols", String(spec.cols));
    let press = 0;
    let presses = 0;
    let open = false;
    const buttons = spec.masks.map((_, i) => {
      const button = el("button", "shoddy-wiring-bulb", String(i + 1));
      button.type = "button";
      button.style.setProperty("--bulb", COLOURS[spec.colours[i]]);
      // Not a click: Space on a focused button would tap the bulb again.
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        if (!open) return;
        presses += 1;
        press = (((presses - 1) % 24) + 1) * 10 + i + 1;
      });
      return button;
    });
    row.append(...buttons);
    io.panel.replaceChildren(...(performs ? [row] : []), tally.node);
    const seen = new Map();
    const raised = new Map();
    let drawn = -1;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const lit = hold ? spec.lit : shared.lit;
        const needed = hold ? spec.par : shared.needed;
        const taps = hold ? 0 : shared.taps;
        const solved = !hold && shared.solved === 1;
        open = performs && !hold && !solved;
        if (performs && !hold) io.signal("press", press);
        if (lit !== drawn) {
          drawn = lit;
          buttons.forEach((button, i) => { button.dataset.lit = lit & (1 << i) ? "1" : "0"; });
        }
        tally.set(`${count(cast, mine, (member) => `${member.slots.taps} taps`)} · can be done in ${spec.par}`);

        lane(surface, layer, { label: "TAPS", colour: taps > spec.par ? INK : GOLD });
        for (let i = 0; i < spec.par; i++) mark(surface, layer, { at: (i + 1) / (spec.par + 1), state: i < taps ? "done" : "todo", time: 0 });
        if (taps > spec.par) surface.text(layer, { x: 588, y: 105, value: `+${taps - spec.par}`, size: 18, weight: 800, align: "right", baseline: "middle", colour: INK, outline: OUTLINE });

        for (let i = 0; i < spots.length; i++) {
          const next = (i + 1) % spec.cols ? spots[i + 1] : null;
          const below = spots[i + spec.cols];
          if (next) surface.trail(layer, spots[i], next, { colour: WIRE, width: 4 });
          if (below) surface.trail(layer, spots[i], below, { colour: WIRE, width: 4 });
        }
        spots.forEach(({ x, y, r }, i) => {
          const colour = COLOURS[spec.colours[i]];
          const on = (lit & (1 << i)) !== 0;
          if (on) surface.disc(layer, { x, y, r, colour, glow: { colour, blur: 18 } });
          else { surface.disc(layer, { x, y, r, colour: DARK }); surface.disc(layer, { x, y, r, colour, stroke: 3, alpha: 0.6 }); }
          if (!hold && !solved && shared.last === i + 1) surface.disc(layer, { x, y, r: r + 6, colour: INK, stroke: 2, alpha: 0.7 });
          surface.text(layer, { x, y: y + 1, value: String(i + 1), size: 15, weight: 800, align: "center", baseline: "middle", colour: on ? NIGHT : INK, alpha: on ? 1 : 0.75 });
        });

        const poses = {};
        cast.forEach((member) => {
          if (seen.has(member.seat) && seen.get(member.seat) !== member.slots.taps) raised.set(member.seat, 0.35);
          seen.set(member.seat, member.slots.taps);
          const left = Math.max(0, (raised.get(member.seat) ?? 0) - dt);
          raised.set(member.seat, left);
          poses[member.seat] = left > 0 ? { armR: 2.6, bob: 4 } : { armR: 1.3 };
        });

        const word = solved ? "ALL LIT!" : needed === 1 ? "1 TAP AWAY" : `${needed} TAPS AWAY`;
        if (grid) surface.text(layer, { x: 400, y: 296, value: word, size: 28, weight: 900, align: "center", baseline: "middle", colour: solved ? GOLD : INK, outline: OUTLINE });
        else sign(surface, layer, { text: word, colour: solved ? GOLD : INK, loud: solved, time });
        if (solved) return { say: "Every bulb is lit!", poses };
        if (!performs) return { say: "They are fixing the lights", poses };
        return { say: `${io.touch ? "Tap" : "Click"} a round button: that bulb and its neighbours flip`, now: !hold && taps === 0, poses };
      },
      unmount() { io.panel.replaceChildren(); },
    };
  },
};
