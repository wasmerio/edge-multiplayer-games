// Four Candles, browser half: a row of candles, one per edge of the picture; wave at an edge to relight its candle.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { CREAM, DARK, GOLD, INK, WARM } from "../../art/theme.js";
import { BOARD, cursor, lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const NAMES =["LEFT", "RIGHT", "TOP", "BOTTOM"];
const ARROWS = ["◀", "▶", "▲", "▼"];
const ZONES = ["left", "right", "top", "bottom"];
const HEIGHT = 110;
const BASE = 395;

// The four edge levels of the mirrored picture: outer cells of the grid, else the half readings.
function edges(got) {
  const z = got.zones;
  if (Array.isArray(z) && z.length === 12) {
    return [Math.max(z[0], z[4], z[8]), Math.max(z[3], z[7], z[11]), Math.max(z[1], z[2]), Math.max(z[9], z[10])];
  }
  return ZONES.map((name) => got[name] ?? 0);
}

export default {
  id: "four-candles",
  name: "Four Candles",
  hint: () => "Keep my candles burning, every one.",
  how: "Candles burn down at the edges of your picture. Wave at an edge to relight its candle.",
  button: "WAVE",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    let preview = null;
    let held = -1;
    let button = false;
    const isAct = (event) => event.code === "Space" || Boolean(event.target?.closest?.('[data-engine-touch="act=1"]'));
    const press = (event) => { if (isAct(event)) button = true; };
    const lift = (event) => { if (event.type !== "keyup" || event.code === "Space") button = false; };
    if (performs) {
      document.addEventListener("keydown", press);
      document.addEventListener("keyup", lift);
      document.addEventListener("pointerdown", press, true);
      document.addEventListener("pointerup", lift, true);
      document.addEventListener("pointercancel", lift, true);
    }
    const pads = el("div", "four-candles-pads");
    if (performs) {
      ARROWS.forEach((arrow, i) => {
        const pad = el("button", "four-candles-pad", arrow);
        pad.type = "button";
        pad.setAttribute("aria-label", `Relight ${NAMES[i].toLowerCase()}`);
        const set = (on) => { held = on ? i : held === i ? -1 : held; if (on) pad.dataset.on = "1"; else delete pad.dataset.on; };
        pad.addEventListener("pointerdown", () => set(true));
        for (const end of ["pointerup", "pointerleave", "pointercancel"]) pad.addEventListener(end, () => set(false));
        pads.append(pad);
      });
      io.panel.append(pads);
    }

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const ready = status === "ready";
        const shown = mine ?? cast[0];
        const slots = shown?.slots ?? {};
        const n = io.spec.n;
        let weakest = -1;
        let low = 256;
        for (let i = 0; i < n; i++) {
          const wax = slots[ZONES[i]] ?? 255;
          if (wax < low) { low = wax; weakest = i; }
        }
        if (performs && !hold) {
          const levels = ready ? edges(io.sensors.read("motion")) : [0, 0, 0, 0];
          if (ready && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
          const aim = held >= 0 ? held : button && weakest >= 0 ? weakest : -1;
          if (aim >= 0) levels[aim] = Math.max(levels[aim], 230);
          levels.forEach((value, i) => io.signal(ZONES[i], value));
        }
        state.set(!performs ? "" : ready ? "Your camera is on. Nothing leaves this device but how much each edge moves."
          : status === "opening" ? "Allow the camera when the browser asks, or tap the arrows to relight." : "No camera: tap the arrows to relight.");
        tally.set(count(cast, mine, (member) => `${member.slots.pct}% lit`));

        const mover = (slots.lead ?? 0) - 1;
        lane(surface, layer, { label: "LIT", colour: GOLD });
        const total = io.spec.total;
        stretch(surface, layer, { from: 0, to: hold ? 0.01 : Math.max(0.01, shared.cursor / total), colour: GOLD, alpha: 0.5 });
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / total });

        const gap = (BOARD.right - BOARD.left - 24) / n;
        for (let i = 0; i < n; i++) {
          const wax = slots[ZONES[i]] ?? 255;
          const x = BOARD.left + 4 + gap * (i + 0.5);
          const h = Math.max(4, (wax / 255) * HEIGHT);
          const burning = wax > 0;
          const windy = shared.wind === i + 1;
          surface.box(layer, { x: x - 14, y: BASE - h, w: 28, h, radius: 5, colour: CREAM, alpha: burning ? 1 : 0.4 });
          if (burning) {
            const flick = Math.sin(time * 14 + i * 2) * 2;
            surface.disc(layer, { x: x + (windy ? flick * 3 : flick * 0.5), y: BASE - h - 12, r: mover === i ? 13 : 9, colour: mover === i ? WARM : GOLD, glow: { colour: GOLD, blur: mover === i ? 26 : 14 } });
          } else surface.disc(layer, { x, y: BASE - h - 8, r: 5, colour: INK, alpha: 0.35 });
          surface.box(layer, { x: x - 50, y: BASE + 8, w: 100, h: 30, radius: 15, colour: DARK, alpha: 0.75 });
          surface.text(layer, { x, y: BASE + 14, value: `${ARROWS[i]} ${NAMES[i]}`, size: 14, weight: 800, align: "center", baseline: "top", colour: mover === i ? GOLD : INK });
        }

        const poses = {};
        for (const member of cast) {
          const side = (member.slots.lead ?? 0) - 1;
          const wave = Math.sin(time * 14) * 0.4;
          const high = side === 2 ? 2.8 : side === 3 ? 1.2 : 2.5;
          poses[member.seat] = { armL: side === 0 || side >= 2 ? high + wave : 0.25, armR: side === 1 || side >= 2 ? high - wave : 0.25 };
        }

        if (hold) return { say: "Wave at the edge of your picture to relight a candle", poses };
        if (!performs) { sign(surface, layer, { text: "WATCH", colour: INK }); return { say: "They keep the candles lit", poses }; }
        const urgent = weakest >= 0 && low < 90;
        sign(surface, layer, { text: urgent ? `WAVE ${NAMES[weakest]}!` : "KEEP THEM LIT", colour: GOLD, loud: urgent && Boolean(mine), time });
        return { say: `Wave at the ${weakest >= 0 ? NAMES[weakest].toLowerCase() : "edge"} of your picture`, now: urgent, poses };
      },
      unmount() {
        preview?.remove();
        document.removeEventListener("keydown", press);
        document.removeEventListener("keyup", lift);
        document.removeEventListener("pointerdown", press, true);
        document.removeEventListener("pointerup", lift, true);
        document.removeEventListener("pointercancel", lift, true);
      },
    };
  },
};
