// Frozen Pond, browser half: the pond drawn as a grid, arrow keys or the pad slide the caroller.
import { el, live, sheet } from "../../kit/panel.js";
import { DARK, GOLD, INK, OUTLINE, SNOW, SNOW_DEEP, WOOD } from "../../art/theme.js";
import { lane, mark } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const CELL = 32;
const TOP = 146;
const KEYS = { ArrowUp: 1, w: 1, ArrowRight: 2, d: 2, ArrowDown: 3, s: 3, ArrowLeft: 4, a: 4 };
const PAD = [[1, "▲"], [4, "◀"], [2, "▶"], [3, "▼"]];
const ICE = "#9fd3ee";
const ICE_ALT = "#8cc5e6";

export default {
  id: "frozen-pond",
  name: "Frozen Pond",
  hint: () => "The quickest way to my door is straight across the pond.",
  how: "Pick a direction: you slide until a rock or the bank stops you. Reach the jetty in few slides. The button starts the pond over.",
  button: "RESTART",

  mount(io) {
    const performs = io.role === "cast";
    const tally = live("line tally");
    const queue = [];
    let count = 0;
    const press = (dir) => { if (performs && queue.length < 3) queue.push(dir); };
    const onKey = (event) => {
      const dir = KEYS[event.key];
      if (!dir) return;
      event.preventDefault();
      press(dir);
    };
    const pad = el("div", "frozen-pond-pad");
    for (const [dir, label] of PAD) {
      const button = el("button", "frozen-pond-key", label);
      button.type = "button";
      button.dataset.dir = String(dir);
      button.addEventListener("pointerdown", (event) => { event.preventDefault(); press(dir); });
      pad.append(button);
    }
    io.panel.replaceChildren(tally.node, ...(io.touch ? [pad] : []));
    if (performs) document.addEventListener("keydown", onKey);
    const shown = { x: 0, y: 0, pond: -1 };

    return {
      frame({ cast, mine, surface, layer, time, dt, hold }) {
        const member = mine ?? cast[0];
        const slots = member?.slots ?? { at: io.spec.ponds[0].start, slides: 0, pond: 0, mode: 0 };
        const index = Math.min(slots.pond, io.spec.ponds.length - 1);
        const pond = io.spec.ponds[index];
        const w = pond.w;
        if (performs && !hold && queue.length) {
          io.signal("dir", queue.shift());
          count += 1;
          io.signal("seq", 1 + (count % 250));
        }
        const left = 400 - (w * CELL) / 2;
        const goal = { x: left + (slots.at % w + 0.5) * CELL, y: TOP + (Math.floor(slots.at / w) + 0.5) * CELL };
        if (shown.pond !== index) Object.assign(shown, goal, { pond: index });
        const ease = Math.min(1, dt * 14);
        shown.x += (goal.x - shown.x) * ease;
        shown.y += (goal.y - shown.y) * ease;
        const moving = Math.abs(goal.x - shown.x) + Math.abs(goal.y - shown.y) > 2;
        tally.set(`Pond ${Math.min(slots.pond + 1, io.spec.ponds.length)} of ${io.spec.ponds.length} · slides ${slots.slides} · best ${pond.par}`);

        lane(surface, layer, { label: "SLIDES", colour: GOLD });
        for (let i = 0; i <= pond.par; i++) {
          const state = i < slots.slides ? (slots.slides > pond.par + 1 ? "past" : "done") : "todo";
          mark(surface, layer, { at: (i + 0.5) / (pond.par + 1), state, time });
        }

        surface.box(layer, { x: left - 8, y: TOP - 8, w: w * CELL + 16, h: w * CELL + 16, radius: 12, colour: DARK, alpha: 0.75 });
        for (let c = 0; c < w * w; c++) {
          const x = left + (c % w) * CELL;
          const y = TOP + Math.floor(c / w) * CELL;
          const cell = pond.grid[c];
          surface.box(layer, { x: x + 1, y: y + 1, w: CELL - 2, h: CELL - 2, radius: 5, colour: (c % w + Math.floor(c / w)) % 2 ? ICE : ICE_ALT });
          if (cell === "#") surface.disc(layer, { x: x + CELL / 2, y: y + CELL / 2, r: CELL * 0.4, colour: SNOW_DEEP, stroke: 3 });
          if (cell === "o") surface.ellipse(layer, { x: x + CELL / 2, y: y + CELL / 2, rx: CELL * 0.36, ry: CELL * 0.3, colour: DARK });
          if (cell === "J") {
            surface.box(layer, { x: x + 1, y: y + 1, w: CELL - 2, h: CELL - 2, radius: 4, colour: WOOD });
            surface.text(layer, { x: x + CELL / 2, y: y + CELL / 2, value: "⚓", size: 18, weight: 800, align: "center", baseline: "middle", colour: SNOW, outline: OUTLINE });
          }
        }
        const sx = left + ((pond.start % w) + 0.5) * CELL;
        const sy = TOP + (Math.floor(pond.start / w) + 0.5) * CELL;
        surface.disc(layer, { x: sx, y: sy, r: 6, colour: INK, stroke: 2, alpha: 0.7 });
        surface.disc(layer, { x: shown.x, y: shown.y, r: CELL * 0.36, colour: member?.colour ?? GOLD, glow: { colour: GOLD, blur: slots.mode ? 16 : 6 } });
        surface.disc(layer, { x: shown.x - 4, y: shown.y - 3, r: 2, colour: DARK });
        surface.disc(layer, { x: shown.x + 4, y: shown.y - 3, r: 2, colour: DARK });

        const poses = member ? { [member.seat]: { armL: moving ? 2.4 : 0.6, armR: moving ? 2.4 : 0.6, bob: moving ? 5 : 0, mouth: slots.mode ? 1 : 0 } } : undefined;
        if (hold) return { say: "Slide the caroller to the jetty ⚓", poses };
        if (!performs) return { say: "They slide across the pond", poses };
        if (slots.mode) return { say: "The jetty! Next pond", poses };
        return { say: io.touch ? "Tap an arrow to slide" : "Press an arrow key to slide", poses };
      },
      unmount() { document.removeEventListener("keydown", onKey); },
    };
  },
};
