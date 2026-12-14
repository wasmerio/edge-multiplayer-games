// Garden Maze, browser half: the maze on the board, hedges that fade, and arrow keys or an arrow pad to walk it.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, PINE } from "../../art/theme.js";
import { lane, stretch } from "../../kit/widgets.js";
import { isOpen, pack } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const BOX = { x: 300, y: 134, size: 200 };
const BACK = "rgba(8, 12, 28, 0.78)";
const BUMP = "#ff8a5c";
const KEYS = { ArrowUp: 1, KeyW: 1, ArrowRight: 2, KeyD: 2, ArrowDown: 3, KeyS: 3, ArrowLeft: 4, KeyA: 4 };
const PAD = [[1, "↑"], [4, "←"], [3, "↓"], [2, "→"]];
const hedge = (alpha) => `rgba(82, 183, 136, ${alpha})`;

export default {
  id: "garden-maze",
  name: "Garden Maze",
  hint: () => "The way to my door is through the hedges. Good luck.",
  how: "Look at the maze before its hedges fade. Then walk from the gate to the gold door from memory, one step per arrow.",
  button: "WALK",

  mount(io) {
    const { n, open, gate, door, dist } = io.spec;
    const cell = BOX.size / n;
    const performs = io.role === "cast";
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const queue = [];
    let walking = false;
    let sent = 0;
    let steps = 0;
    let wait = 0;
    const press = (d) => { if (walking && queue.length < 3) queue.push(d); };
    const onKey = (event) => {
      const d = KEYS[event.code];
      if (!d || event.repeat) return;
      if (event.code.startsWith("Arrow")) event.preventDefault();
      press(d);
    };
    if (performs) {
      window.addEventListener("keydown", onKey);
      const pad = el("div", "garden-maze-pad");
      for (const [d, arrow] of PAD) {
        const button = el("button", "", arrow);
        button.type = "button";
        button.dataset.dir = String(d);
        button.addEventListener("pointerdown", (event) => { event.preventDefault(); press(d); });
        pad.append(button);
      }
      io.panel.append(pad);
    }
    const strode = new Map();
    const at = (x, y) => ({ x: BOX.x + (x + 0.5) * cell, y: BOX.y + (y + 0.5) * cell });
    // The side of a square that faces direction d, as a line.
    const side = (surface, layer, x, y, d, colour, width) => {
      const left = BOX.x + x * cell;
      const top = BOX.y + y * cell;
      const from = { x: left + (d === 2 ? cell : 0), y: top + (d === 3 ? cell : 0) };
      const to = { x: left + (d === 4 ? 0 : cell), y: top + (d === 1 ? 0 : cell) };
      surface.trail(layer, from, to, { colour, width });
    };

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const clock = hold ? 0 : shared.clock;
        walking = !hold && clock >= io.spec.show;
        const shown = Math.max(0, Math.min(1, (io.spec.show - clock) / 15));
        const lead = mine ?? cast[0];
        const won = Boolean(lead?.slots.won);
        if (performs && walking) {
          wait -= dt;
          if (queue.length && wait <= 0) { steps += 1; sent = pack(steps, queue.shift()); wait = 0.1; }
          io.signal("move", sent);
        }
        tally.set(count(cast, mine, (member) => `${member.slots.steps} steps · ${member.slots.bumps} bumps`));

        lane(surface, layer, { label: walking ? "WALK" : "LOOK", colour: walking ? PINE : GOLD });
        if (!walking) stretch(surface, layer, { from: 0, to: hold ? 1 : 1 - clock / io.spec.show, colour: GOLD });
        else if (lead) {
          const part = 1 - dist[lead.slots.y * n + lead.slots.x] / dist[gate];
          if (part > 0) stretch(surface, layer, { from: 0, to: part, colour: PINE });
        }

        surface.box(layer, { x: BOX.x - 10, y: BOX.y - 10, w: BOX.size + 20, h: BOX.size + 20, radius: 12, colour: BACK });
        for (let i = 0; i < n * n; i++) {
          const x = i % n;
          const y = Math.floor(i / n);
          if (shown > 0 && open[i] === 0) surface.box(layer, { x: BOX.x + x * cell, y: BOX.y + y * cell, w: cell, h: cell, colour: hedge(shown * 0.55) });
          if (shown > 0 && y > 0 && !isOpen(open, i, 1)) side(surface, layer, x, y, 1, hedge(shown), 6);
          if (shown > 0 && x > 0 && !isOpen(open, i, 4)) side(surface, layer, x, y, 4, hedge(shown), 6);
        }
        surface.box(layer, { x: BOX.x, y: BOX.y, w: BOX.size, h: BOX.size, radius: 4, colour: hedge(1), stroke: 6 });
        const start = at(gate % n, Math.floor(gate / n));
        surface.disc(layer, { x: start.x, y: start.y, r: cell * 0.3, colour: INK, stroke: 3, alpha: 0.6 });
        const goal = at(door % n, Math.floor(door / n));
        surface.box(layer, { x: goal.x - cell * 0.2, y: goal.y - cell * 0.3, w: cell * 0.4, h: cell * 0.6, radius: 4, colour: GOLD, glow: { colour: GOLD, blur: won ? 22 : 10 } });

        const poses = {};
        for (const member of cast) {
          const spot = at(member.slots.x, member.slots.y);
          if (member.slots.flash) side(surface, layer, member.slots.x, member.slots.y, member.slots.flash, BUMP, 8);
          surface.disc(layer, { x: spot.x, y: spot.y, r: cell * 0.24, colour: member.colour, glow: member === mine ? { colour: member.colour, blur: 12 } : undefined });
          surface.disc(layer, { x: spot.x, y: spot.y, r: cell * 0.24, colour: INK, stroke: 3 });
          const was = strode.get(member.seat) ?? { steps: member.slots.steps, left: 0 };
          if (member.slots.steps !== was.steps) { was.steps = member.slots.steps; was.left = 0.3; }
          was.left = Math.max(0, was.left - dt);
          strode.set(member.seat, was);
          poses[member.seat] = member.slots.won ? { armL: 2.6, armR: 2.6, mouth: 1 } : was.left > 0 ? { walk: true, bob: Math.abs(Math.sin(time * 14)) * 5 } : {};
        }

        if (hold) return { say: "Remember the way from the gate to the gold door", poses };
        if (won) return { say: "At the door!", poses };
        if (!walking) return { say: `Remember the way: the hedges fade in ${Math.ceil((io.spec.show - clock) / 30)} s`, poses };
        if (!performs) return { say: "They walk the maze from memory", poses };
        return { say: io.touch ? "Tap the arrows: walk to the gold door" : "Arrow keys: walk to the gold door", now: steps === 0, poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
      },
    };
  },
};
