// Roast Chestnuts, browser half: three pans with a closing ring, a gold arc to serve in, and a tap button for each pan.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { DARK, GOLD, INK, WARM, WOOD } from "../../art/theme.js";
import { TAU } from "../../kit/motion.js";
import { lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const TOP = -TAU / 4;
const BURNT = "#ff8a5c";
const NUT = "#9a5f2e";
const KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };

export default {
  id: "roast-chestnuts",
  name: "Roast Chestnuts",
  hint: () => "He smells burning long before you do.",
  how: "Tap an empty pan to start a chestnut. When the ring reaches the gold arc, tap again to serve it.",
  button: "TAP PAN",

  mount(io) {
    const performs = io.role === "cast";
    const pans = io.spec.pans;
    const tally = live("line tally");
    const buttons = pans.map((_, i) => el("button", "roast-chestnuts-pan", io.touch ? `Pan ${i + 1}` : pans.length > 1 ? `Pan ${i + 1} (key ${i + 1})` : "Pan (Space)"));
    const row = el("div", "roast-chestnuts-row");
    row.append(...buttons);
    io.panel.replaceChildren(tally.node, ...(performs ? [row] : []));
    const counters = pans.map(() => 0);
    let flash = 0;
    const press = (i) => { counters[i] = (counters[i] + 1) & 3; flash = 0.2; };
    buttons.forEach((button, i) => button.addEventListener("pointerdown", (event) => { event.preventDefault(); press(i); }));
    const onKey = (event) => {
      const i = KEYS[event.code];
      if (i === undefined || i >= pans.length || event.repeat) return;
      press(i);
    };
    if (performs) window.addEventListener("keydown", onKey);
    const x = (i) => 426 + (i - (pans.length - 1) / 2) * 130;

    return {
      frame({ cast, mine, surface, layer, time, dt, hold }) {
        const view = mine ?? cast[0];
        if (performs && !hold) io.signal("taps", counters.reduce((bits, c, i) => bits | (c << (i * 2)), 0));
        flash = Math.max(0, flash - dt);
        tally.set(count(cast, mine, (member) => `${member.slots.served}/${io.spec.order}`));
        buttons.forEach((button, i) => { button.disabled = hold; const v = view?.slots[`pan${i + 1}`] ?? 0; button.dataset.state = v === 255 ? "burnt" : v > 0 && v - 1 >= pans[i].roast ? "ready" : "idle"; });

        const served = view?.slots.served ?? 0;
        lane(surface, layer, { label: "SERVED", colour: GOLD });
        if (served > 0) stretch(surface, layer, { from: 0, to: Math.min(1, served / io.spec.order), colour: GOLD });

        let ready = false;
        let burnt = false;
        let empty = false;
        pans.forEach((pan, i) => {
          const value = view?.slots[`pan${i + 1}`] ?? 0;
          const total = pan.roast + pan.open;
          const age = value - 1;
          const done = value === 255;
          const inArc = !done && value > 0 && age >= pan.roast;
          ready ||= inArc;
          burnt ||= done;
          empty ||= value === 0;
          const px = x(i);
          const py = 270;
          surface.disc(layer, { x: px, y: py, r: 44, colour: DARK, alpha: 0.85 });
          surface.disc(layer, { x: px, y: py, r: 44, colour: WOOD, stroke: 4 });
          surface.arc(layer, { x: px, y: py, r: 56, from: TOP, to: TOP + TAU, colour: INK, width: 5, alpha: 0.25 });
          surface.arc(layer, { x: px, y: py, r: 56, from: TOP + TAU * (pan.roast / total), to: TOP + TAU, colour: GOLD, width: 9 });
          if (value > 0) surface.arc(layer, { x: px, y: py, r: 56, from: TOP, to: TOP + TAU * (done ? 1 : Math.min(1, age / total)), colour: done ? BURNT : inArc ? WARM : INK, width: 5 });
          if (value > 0) surface.disc(layer, { x: px, y: py, r: 17 + (inArc ? Math.sin(time * 14) * 2 : 0), colour: done ? "#2a1a14" : NUT, glow: inArc ? { colour: GOLD, blur: 16 } : undefined });
          else surface.text(layer, { x: px, y: py, value: "TAP", size: 18, weight: 800, align: "center", baseline: "middle", colour: INK, alpha: 0.6 });
          if (pans.length > 1) surface.text(layer, { x: px, y: py + 76, value: String(i + 1), size: 18, weight: 800, align: "center", baseline: "middle", colour: INK });
        });

        const poses = performs && io.seat !== undefined ? { [io.seat]: { armR: ready || flash > 0 ? -2.4 : -0.4, armL: 0.3 } } : undefined;
        if (!performs) {
          sign(surface, layer, { text: "ROASTING", colour: INK });
          return { say: "They roast chestnuts for the neighbour", poses };
        }
        if (hold) {
          sign(surface, layer, { text: "ROAST", colour: GOLD });
          return { say: pans.length > 1 ? "Tap a pan to start a chestnut, tap it again in the gold arc" : "Tap the pan to start a chestnut, tap it again in the gold arc" };
        }
        const text = ready ? "SERVE!" : burnt ? "EMPTY IT" : empty ? "DROP ONE" : "WAIT";
        sign(surface, layer, { text, colour: burnt && !ready ? BURNT : GOLD, loud: ready, time });
        const say = ready ? "Tap that pan now" : burnt ? "Tap the burnt pan to empty it" : empty ? "Tap an empty pan to start a chestnut" : "Wait for the ring to reach the gold arc";
        return { say, now: ready, poses };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
