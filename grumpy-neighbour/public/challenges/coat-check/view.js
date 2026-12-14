// Coat Check, browser half: guests show their hats on the board; the rack in the panel is tapped to give them back.
import { el, sheet } from "../../kit/panel.js";
import { DARK, GOLD, INK, PALETTE, SKIN, shade } from "../../art/theme.js";
import { cursor, lane, mark, sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const HAT_COLOURS = ["#e84a5f", "#2a9d8f", "#4d8dff", "#c77dff", "#ffd166"];
const MISS = "#ff8a5c";

// A hat as parts in its own units: the base sits at 0, the hat grows upward.
function parts([shape, pattern, colour]) {
  const body = HAT_COLOURS[colour];
  const edge = shade(body, -0.3);
  const accent = colour === 4 ? DARK : INK;
  const list = [];
  if (shape === 0) list.push({ k: "box", x: -15, y: -40, w: 30, h: 40, r: 3, c: body }, { k: "box", x: -24, y: -6, w: 48, h: 7, r: 3, c: edge });
  if (shape === 1) list.push({ k: "disc", x: 0, y: -8, r: 21, c: body }, { k: "box", x: -26, y: -4, w: 52, h: 7, r: 3, c: edge });
  if (shape === 2) list.push({ k: "poly", p: [[-20, 0], [20, 0], [0, -52]], c: body }, { k: "disc", x: 0, y: -54, r: 5, c: INK });
  if (shape === 3) list.push({ k: "ellipse", x: 0, y: -9, rx: 27, ry: 11, c: body }, { k: "box", x: -2, y: -26, w: 4, h: 9, r: 2, c: edge });
  if (pattern === 1) list.push({ k: "box", x: -7, y: -26, w: 4, h: 20, r: 1, c: accent }, { k: "box", x: 3, y: -26, w: 4, h: 20, r: 1, c: accent });
  if (pattern === 2) list.push({ k: "disc", x: -8, y: -10, r: 3.5, c: accent }, { k: "disc", x: 8, y: -10, r: 3.5, c: accent }, { k: "disc", x: 0, y: -22, r: 3.5, c: accent });
  if (pattern === 3) list.push({ k: "box", x: -14, y: -14, w: 28, h: 7, r: 1, c: accent });
  return list;
}

function drawHat(surface, layer, hat, x, y, s) {
  for (const p of parts(hat)) {
    if (p.k === "box") surface.box(layer, { x: x + p.x * s, y: y + p.y * s, w: p.w * s, h: p.h * s, radius: p.r * s, colour: p.c });
    if (p.k === "disc") surface.disc(layer, { x: x + p.x * s, y: y + p.y * s, r: p.r * s, colour: p.c });
    if (p.k === "ellipse") surface.ellipse(layer, { x: x + p.x * s, y: y + p.y * s, rx: p.rx * s, ry: p.ry * s, colour: p.c });
    if (p.k === "poly") surface.poly(layer, { points: p.p.map(([px, py]) => ({ x: x + px * s, y: y + py * s })), colour: p.c });
  }
}

// The same hat on a small page canvas, through a surface that fills plain shapes.
function hatCanvas(hat) {
  const canvas = el("canvas");
  canvas.width = 120;
  canvas.height = 132;
  const c = canvas.getContext("2d");
  const fill = (colour, path) => { c.fillStyle = colour; c.beginPath(); path(); c.fill(); };
  const flat = {
    box: (_, o) => fill(o.colour, () => c.roundRect(o.x, o.y, o.w, o.h, o.radius)),
    disc: (_, o) => fill(o.colour, () => c.arc(o.x, o.y, o.r, 0, 7)),
    ellipse: (_, o) => fill(o.colour, () => c.ellipse(o.x, o.y, o.rx, o.ry, 0, 0, 7)),
    poly: (_, o) => fill(o.colour, () => o.points.forEach((pt, i) => (i ? c.lineTo(pt.x, pt.y) : c.moveTo(pt.x, pt.y)))),
  };
  drawHat(flat, null, hat, 60, 116, 2);
  return canvas;
}

export default {
  id: "coat-check",
  name: "Coat Check",
  hint: () => "She took every hat at the door and forgot whose is whose.",
  how: "Watch which guest wears which hat. When a guest comes back, tap their hat on the rack.",
  button: "HATS",

  mount(io) {
    const { guests, order, rack } = io.spec;
    const performs = io.role === "cast";
    const buttons = rack.map((g) => {
      const button = el("button", "coat-hat");
      button.type = "button";
      button.append(hatCanvas(guests[g].hat));
      button.addEventListener("click", () => {
        if (!performs || slot < 0 || chosen.slot === slot) return;
        chosen = { slot, value: ((slot % 15) << 4) | (g + 1) };
      });
      return { g, button };
    });
    const row = el("div", "coat-rack");
    row.append(...buttons.map((b) => b.button));
    io.panel.replaceChildren(row);
    let slot = -1;
    let chosen = { slot: -1, value: 0 };
    let marks = "";

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const n = guests.length;
        const { phase, idx, left } = hold ? { phase: 0, idx: 0, left: 15 } : shared;
        slot = !hold && performs && phase === 3 ? idx : -1;
        if (slot >= 0 && chosen.slot === slot) io.signal("pick", chosen.value);
        const me = (mine ?? cast[0])?.slots ?? { pick: 0, hit: 0 };
        const asking = phase === 3;
        const guest = guests[asking ? order[idx] : Math.min(idx, n - 1)];
        const state = asking ? (chosen.slot === idx ? chosen.value & 15 : me.pick) : 0;
        const right = asking && state === order[idx] + 1;

        const next = `${asking ? "a" : "s"}${state}${slot >= 0}`;
        if (next !== marks) {
          marks = next;
          buttons.forEach(({ g, button }) => {
            button.disabled = slot < 0 || state > 0;
            button.dataset.state = state === g + 1 ? (right ? "right" : "wrong") : "";
          });
        }

        const list = n;
        lane(surface, layer, { label: asking ? "BACK" : "WATCH", colour: asking ? GOLD : INK });
        for (let i = 0; i < list; i++) {
          const passed = asking ? i < idx : phase > 1 || i < idx;
          mark(surface, layer, { at: (i + 0.5) / list, state: passed ? "done" : "wait", colour: GOLD, time });
        }
        cursor(surface, layer, { at: asking ? (idx + 1 - left / io.spec.ask) / n : phase === 1 ? (idx + 1 - left / io.spec.show) / n : phase > 1 ? 1 : 0, colour: asking ? GOLD : INK });

        const x = 400 - (phase === 1 ? Math.max(0, 1 - (1 - left / io.spec.show) * 5) * 140 : 0);
        const coat = PALETTE[guest.coat];
        surface.ellipse(layer, { x, y: 392, rx: 34, ry: 7, colour: "rgba(10, 16, 40, 0.3)" });
        surface.box(layer, { x: x - 24, y: 330, w: 48, h: 60, radius: 14, colour: coat });
        surface.box(layer, { x: x - 26, y: 372, w: 52, h: 10, radius: 5, colour: shade(coat, -0.28) });
        surface.disc(layer, { x, y: 312, r: 19, colour: SKIN });
        surface.disc(layer, { x: x - 7, y: 310, r: 2.4, colour: DARK });
        surface.disc(layer, { x: x + 7, y: 310, r: 2.4, colour: DARK });
        surface.ellipse(layer, { x, y: 321, rx: 5, ry: 1.8, colour: "#7a2f3b" });
        if (!asking || state > 0) drawHat(surface, layer, guest.hat, x, 296, 1.15);
        surface.text(layer, { x, y: 412, value: guest.name, size: 20, weight: 800, align: "center", baseline: "middle", colour: INK, outline: { colour: "rgba(8, 12, 28, 0.85)", width: 5 } });

        if (hold || phase === 0) {
          sign(surface, layer, { text: "WATCH", colour: INK });
          return { say: "Watch which guest hands in which hat" };
        }
        if (phase === 1) {
          sign(surface, layer, { text: "REMEMBER", colour: INK });
          return { say: `${guest.name} hands in this hat` };
        }
        if (phase === 2) {
          sign(surface, layer, { text: "GET READY", colour: INK });
          return { say: "The guests come back in a new order" };
        }
        if (phase === 4) {
          sign(surface, layer, { text: "THANKS", colour: GOLD });
          return { say: "All the hats are given back" };
        }
        if (state > 0) {
          sign(surface, layer, { text: right ? "THAT'S IT!" : "NOT QUITE", colour: right ? GOLD : MISS });
          return { say: right ? "Right hat" : "Wrong hat: the guest shows theirs" };
        }
        sign(surface, layer, { text: `${guest.name.toUpperCase()}?`, colour: GOLD, loud: performs, time });
        return { say: performs ? `Tap ${guest.name}'s hat on the rack` : "They pick the hats", now: performs };
      },
      unmount() { io.panel.replaceChildren(); },
    };
  },
};
