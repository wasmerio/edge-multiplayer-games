// Finger Tangle, browser half: six pads on the board, held with the home-row keys or the touch pads in the panel.
import { HOLD, PADS } from "./rules.js";
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { cursor, lane, mark, sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const KEYS = ["S", "D", "F", "J", "K", "L"];
const CODES = KEYS.map((key) => `Key${key}`);
const MISS = "#ff8a5c";
const BACK = "rgba(8, 12, 28, 0.72)";
const PAD = { x: 214, y: 222, w: 52, h: 48 };
const padX = (i) => PAD.x + i * 60 + (i >= 3 ? 20 : 0);
const lit = (mask) => KEYS.map((_, i) => i).filter((i) => mask & (1 << i));

export default {
  id: "finger-tangle",
  name: "Finger Tangle",
  hint: () => "Hold this ribbon. And this. And that one.",
  how: "Some of the six pads light up. Hold exactly those, all at once, until the bow is tied.",
  button: "HOLD",

  mount(io) {
    const performs = io.role === "cast";
    const names = io.touch ? ["1", "2", "3", "4", "5", "6"] : KEYS;
    const tally = live("line tally");
    const help = el("p", "line", !performs ? "" : io.touch ? "Hold the lit pads below with several fingers." : "Keys S D F and J K L are the six pads.");
    io.panel.replaceChildren(help, tally.node);
    let held = 0;
    const set = (i, down) => { held = down ? held | (1 << i) : held & ~(1 << i); };
    const keydown = (event) => { const i = CODES.indexOf(event.code); if (i >= 0) set(i, true); };
    const keyup = (event) => { const i = CODES.indexOf(event.code); if (i >= 0) set(i, false); };
    const clear = () => { held = 0; };
    const buttons = [];
    if (performs) {
      addEventListener("keydown", keydown);
      addEventListener("keyup", keyup);
      addEventListener("blur", clear);
      if (io.touch) {
        const row = el("div", "finger-tangle-pads");
        for (let i = 0; i < PADS; i++) {
          const pad = el("button", "finger-tangle-pad", names[i]);
          pad.type = "button";
          pad.addEventListener("pointerdown", (event) => { event.preventDefault(); set(i, true); });
          for (const type of ["pointerup", "pointercancel", "pointerleave"]) pad.addEventListener(type, () => set(i, false));
          pad.addEventListener("contextmenu", (event) => event.preventDefault());
          buttons.push(pad);
          row.append(pad);
        }
        io.panel.append(row);
      }
    }
    const bows = io.spec.bows;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        if (performs && !hold) io.signal("pads", held);
        const shown = mine ?? cast[0];
        const slots = shown?.slots ?? { held: 0, prog: 0, tied: 0 };
        const bow = hold ? 0 : Math.min(shared.bow, bows.length - 1);
        const want = bows[bow];
        const tied = !hold && (slots.tied & (1 << bow)) !== 0;
        const down = performs && held ? held : slots.held;
        tally.set(count(cast, mine, (member) => `${lit(member.slots.tied).length}/${bows.length} bows`));

        lane(surface, layer, { label: "BOWS", colour: GOLD });
        bows.forEach((_, i) => mark(surface, layer, { at: (i + 0.5) / bows.length, state: slots.tied & (1 << i) ? "done" : i < bow ? "past" : "todo", time: i === bow ? time : 0 }));
        cursor(surface, layer, { at: hold ? 0 : shared.at / io.spec.total });

        for (let i = 0; i < PADS; i++) {
          const on = (want & (1 << i)) !== 0;
          const pressed = (down & (1 << i)) !== 0;
          const colour = pressed ? (on ? (tied ? PINE : GOLD) : MISS) : on && !tied ? GOLD : INK;
          const box = { x: padX(i), y: PAD.y, w: PAD.w, h: PAD.h, radius: 10 };
          surface.box(layer, { ...box, colour: pressed ? colour : BACK, glow: pressed && on ? { colour, blur: 12 } : undefined });
          surface.box(layer, { ...box, colour, stroke: on && !tied ? 4 : 2, alpha: on || pressed ? 1 : 0.4 });
          surface.text(layer, { x: box.x + PAD.w / 2, y: PAD.y + PAD.h / 2, value: names[i], size: 24, weight: 900, align: "center", baseline: "middle", colour: pressed ? "#10142c" : colour, outline: pressed ? undefined : OUTLINE, alpha: on || pressed ? 1 : 0.45 });
          const state = pressed ? "down" : on && !tied ? "lit" : "";
          if (buttons[i] && buttons[i].dataset.state !== state) buttons[i].dataset.state = state;
        }
        // The ribbon fills while exactly the lit pads are held.
        const full = padX(PADS - 1) + PAD.w - PAD.x;
        const part = tied ? 1 : slots.prog / HOLD;
        surface.box(layer, { x: PAD.x, y: PAD.y + PAD.h + 8, w: full, h: 10, radius: 5, colour: BACK });
        if (part > 0.02) surface.box(layer, { x: PAD.x, y: PAD.y + PAD.h + 8, w: Math.max(10, full * part), h: 10, radius: 5, colour: tied ? PINE : GOLD });

        // The caroller's arms follow the hands: one arm per side of the row.
        const poses = {};
        for (const member of cast) {
          const left = lit(member.slots.held & 7).length;
          const right = lit(member.slots.held >> 3).length;
          const shake = Math.sin(time * 18 + member.seat) * 0.12 * (member.slots.prog / HOLD);
          poses[member.seat] = { armL: 0.3 + left * 0.8 + shake, armR: 0.3 + right * 0.8 - shake, bob: member.slots.prog > 0 ? 2 : 0 };
        }
        const which = lit(want).map((i) => names[i]);
        if (hold) {
          sign(surface, layer, { text: which.join(" + "), colour: GOLD });
          return { say: "Hold the lit pads all at once until the bow is tied", poses };
        }
        if (tied) {
          sign(surface, layer, { text: "TIED!", colour: PINE });
          return { say: bow < bows.length - 1 ? "Tied! The next pads light up in a moment" : "Tied! That was the last bow", poses };
        }
        sign(surface, layer, { text: which.join(" + "), colour: GOLD, loud: Boolean(mine) && down !== want, time });
        if (!mine) return { say: "They hold the lit pads to tie a bow", poses };
        const extra = down & ~want;
        const say = extra ? `Let go of ${lit(extra).map((i) => names[i]).join(" and ")}`
          : down === want ? "Keep holding until the ribbon is full"
            : `Hold ${io.touch ? "pads" : "keys"} ${which.join(" + ")} at the same time`;
        return { say, now: down !== want, poses };
      },
      unmount() {
        removeEventListener("keydown", keydown);
        removeEventListener("keyup", keyup);
        removeEventListener("blur", clear);
      },
    };
  },
};
