// Tangled Lights, browser half: one-colour cords from the plugs to the bulbs, the star bulb glows, the plugs are tapped in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, GRUMPY, INK, OUTLINE, PINE, WARM } from "../../art/theme.js";

sheet(new URL("./style.css", import.meta.url));

const WATCH = 20;
const TOP = 100;
const BOTTOM = 286;
const GAP = 88;
const smooth = (t) => t * t * (3 - 2 * t);

export default {
  id: "tangled-lights",
  name: "Tangled Lights",
  hint: () => "Every year his lights come out of the box in one knot.",
  how: "One bulb is the star. Follow its cord with your eyes down to the plug, then tap that plug.",
  button: "TAP",

  mount(io) {
    const { cords, rounds } = io.spec;
    const performs = io.role === "cast";
    const tally = live("line tally");
    const row = el("div", "tl-plugs");
    let chosen = 0;
    let round = -1;
    let within = 0;
    const pick = (n) => { if (performs && round >= 0 && within >= WATCH && !chosen) chosen = n; };
    const buttons = Array.from({ length: cords }, (_, i) => {
      const button = el("button", "tl-plug", String(i + 1));
      button.type = "button";
      button.addEventListener("pointerdown", (event) => { event.preventDefault(); pick(i + 1); });
      row.append(button);
      return button;
    });
    io.panel.replaceChildren(tally.node, row);
    const onKey = (event) => { const n = Number(event.key); if (n >= 1 && n <= cords) pick(n); };
    window.addEventListener("keydown", onKey);
    const xs = Array.from({ length: cords }, (_, i) => 400 + (i - (cords - 1) / 2) * GAP);
    let shown = "";

    // The x of a cord at height t (0 plug, 1 bulb) in a round.
    const paths = rounds.map((each) => {
      const spots = Array.from({ length: cords }, (_, p) => [p]);
      for (const swaps of each.layers) {
        const now = spots.map((trail) => trail[trail.length - 1]);
        spots.forEach((trail, p) => {
          const at = swaps.find((s) => s === now[p] || s + 1 === now[p]);
          trail.push(at === undefined ? now[p] : now[p] === at ? at + 1 : at);
        });
      }
      return spots;
    });
    const xOf = (round, p, t) => {
      const trail = paths[round][p];
      const span = trail.length - 1;
      const k = Math.min(span - 1, Math.floor(t * span));
      const u = smooth(t * span - k);
      const x = xs[trail[k]] + (xs[trail[k + 1]] - xs[trail[k]]) * u;
      return x + Math.sin(t * 9 + rounds[round].wobble[p] / 100) * 6 * Math.sin(Math.PI * t);
    };

    return {
      frame({ shared, cast, mine, surface, layer, hold }) {
        const now = Math.min(shared.round, rounds.length - 1);
        if (now !== round) { round = now; chosen = 0; }
        within = hold ? 0 : shared.within;
        const live1 = mine ?? cast[0];
        const tapped = hold ? 0 : live1?.slots.tapped ?? 0;
        const result = hold ? 0 : live1?.slots.result ?? 0;
        const acting = performs && !hold && within >= WATCH;
        if (acting) io.signal("plug", chosen);
        else if (performs && !hold) io.signal("plug", 0);
        const state = `${tapped || chosen}:${result}:${acting}`;
        if (state !== shown) {
          shown = state;
          buttons.forEach((button, i) => { button.dataset.state = result && i + 1 === (tapped || chosen) ? (result === 1 ? "right" : "wrong") : i + 1 === chosen ? "picked" : ""; button.disabled = !acting; });
        }
        tally.set(`Round ${now + 1}/${rounds.length} · ${count(cast, mine, (member) => `${member.slots.right} right`)}`);

        const each = rounds[now];
        for (let p = 0; p < cords; p++) {
          const star = result && p === each.answer;
          const colour = star ? GOLD : PINE;
          for (let s = 0; s < 36; s++) {
            const a = s / 36;
            const b = (s + 1) / 36;
            surface.trail(layer, { x: xOf(now, p, a), y: BOTTOM - a * (BOTTOM - TOP) }, { x: xOf(now, p, b), y: BOTTOM - b * (BOTTOM - TOP) }, { colour, width: star ? 6 : 4 });
          }
          surface.box(layer, { x: xs[p] - 14, y: BOTTOM, w: 28, h: 20, radius: 5, colour: result && p + 1 === tapped ? (result === 1 ? GOLD : "#ff8a5c") : INK });
          surface.text(layer, { x: xs[p], y: BOTTOM + 10, value: String(p + 1), size: 15, weight: 800, align: "center", baseline: "middle", colour: "#0e1730" });
        }
        for (let i = 0; i < cords; i++) {
          const lit = i === each.star;
          surface.disc(layer, { x: xs[i], y: TOP - 12, r: lit ? 15 : 10, colour: lit ? WARM : GRUMPY, glow: lit ? { colour: GOLD, blur: 22 } : undefined });
        }
        surface.text(layer, { x: xs[each.star] + (each.star < cords / 2 ? 26 : -26), y: TOP - 12, value: "STAR", size: 15, weight: 800, align: each.star < cords / 2 ? "left" : "right", baseline: "middle", colour: GOLD, outline: OUTLINE });

        if (hold) return { say: "Watch the glowing bulb, then tap its plug" };
        if (!performs) return { say: "They are tracing a cord" };
        if (result) return { say: result === 1 ? "That is the plug!" : "Not that one. The gold cord was it" };
        if (!acting) return { say: "Follow the glowing bulb's cord down" };
        return { say: "Tap the plug at the end of the star's cord", now: true };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
