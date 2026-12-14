// Lantern Float, browser half: a strip of night sky with the band to stay in, and one paper lantern per performer.
import { SKY } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE, WARM } from "../../art/theme.js";
import { cursor, lane, stretch } from "../../kit/widgets.js";

const BOX = { x: 290, y: 140, w: 220, h: 150 };
const BACK = "rgba(8, 12, 28, 0.72)";
const MISS = "#ff8a5c";
const yOf = (height) => BOX.y + BOX.h - Math.max(0, Math.min(1, height)) * BOX.h;

function lantern(surface, layer, { x, y, colour, lit, inside }) {
  surface.trail(layer, { x, y: y - 15 }, { x, y: y - 11 }, { colour: INK, width: 2 });
  surface.box(layer, { x: x - 9, y: y - 11, w: 18, h: 22, radius: 6, colour: inside ? WARM : MISS, glow: { colour: inside ? GOLD : MISS, blur: lit ? 22 : 8 } });
  surface.box(layer, { x: x - 9, y: y - 11, w: 18, h: 22, radius: 6, colour, stroke: 3 });
  surface.disc(layer, { x, y: y + 4, r: lit ? 5 : 3, colour: lit ? "#fff6d8" : GOLD });
}

export default {
  id: "lantern-float",
  name: "Lantern Float",
  hint: () => "Keep that lantern out of my gutter and off my roof.",
  how: "Hold the button and the lantern rises; let go and it sinks. Keep it inside the glowing band.",
  button: "LIFT",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const start = io.spec.way[0];
    const shown = new Map();

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const band = hold ? start : shared.band;
        const half = hold ? io.spec.half[0] : shared.half;
        const tick = hold ? 0 : shared.tick;
        const me = mine ?? cast[0];
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        lane(surface, layer, { label: "TIME", colour: INK });
        if (tick > 0) stretch(surface, layer, { from: 0, to: tick / io.spec.total, colour: GOLD, alpha: 0.6 });
        for (const gust of io.spec.gusts) stretch(surface, layer, { from: gust.at / io.spec.total, to: (gust.at + 24) / io.spec.total, colour: PINE, alpha: 0.9 });
        cursor(surface, layer, { at: tick / io.spec.total });

        surface.box(layer, { ...BOX, radius: 12, colour: BACK });
        const top = Math.max(BOX.y + 2, yOf((band + half) / SKY));
        const foot = Math.min(BOX.y + BOX.h - 2, yOf((band - half) / SKY));
        const ok = hold || !me || me.slots.inside === 1;
        surface.box(layer, { x: BOX.x + 2, y: top, w: BOX.w - 4, h: foot - top, radius: 6, colour: GOLD, alpha: ok ? 0.3 : 0.16 });
        surface.trail(layer, { x: BOX.x + 2, y: top }, { x: BOX.x + BOX.w - 2, y: top }, { colour: GOLD, width: 3 });
        surface.trail(layer, { x: BOX.x + 2, y: foot }, { x: BOX.x + BOX.w - 2, y: foot }, { colour: GOLD, width: 3 });
        surface.box(layer, { ...BOX, radius: 12, colour: INK, stroke: 2, alpha: 0.8 });
        surface.text(layer, { x: BOX.x - 10, y: BOX.y + 8, value: "ROOF", size: 13, weight: 800, align: "right", baseline: "middle", colour: INK, outline: OUTLINE });
        surface.text(layer, { x: BOX.x - 10, y: BOX.y + BOX.h - 8, value: "GUTTER", size: 13, weight: 800, align: "right", baseline: "middle", colour: INK, outline: OUTLINE });

        const gust = hold ? 0 : shared.gust;
        if (gust) surface.text(layer, { x: BOX.x + BOX.w + 12, y: BOX.y + 20, value: gust === 1 ? "GUST ▲" : "GUST ▼", size: 18, weight: 900, align: "left", baseline: "middle", colour: PINE, outline: OUTLINE });

        const poses = {};
        const gap = BOX.w / (cast.length + 1);
        cast.forEach((member, i) => {
          const target = hold ? start / SKY : member.slots.height / 255;
          const was = shown.get(member.seat) ?? target;
          const height = was + (target - was) * Math.min(1, dt * 14);
          shown.set(member.seat, height);
          const lit = !hold && member.slots.held === 1;
          lantern(surface, layer, { x: BOX.x + gap * (i + 1), y: yOf(height), colour: member.colour ?? INK, lit, inside: hold || member.slots.inside === 1 });
          poses[member.seat] = lit ? { armR: -2.6, armL: -2.6, bob: Math.sin(time * 9) * 1.5, mouth: 0.5 } : { armR: -0.6 };
        });

        if (hold || !me) return { key: "act", say: "Hold to rise, let go to sink: stay in the gold band", poses };
        const height = (me.slots.height / 255) * SKY;
        const low = height < band - half * 0.45;
        const high = height > band + half * 0.45;
        const word = low ? "HOLD ▲" : high ? "LET GO ▼" : "STEADY";
        surface.text(layer, { x: BOX.x + BOX.w + 12, y: BOX.y + BOX.h / 2, value: word, size: 24, weight: 900, align: "left", baseline: "middle", colour: ok ? GOLD : MISS, outline: OUTLINE });
        if (!mine) return { say: "They keep the lantern in the gold band", poses };
        return { key: "act", say: low ? "Hold: the lantern is sinking out of the band" : high ? "Let go: the lantern is rising out of the band" : "Feather the button to stay in the gold band", now: low, poses };
      },
      unmount() {},
    };
  },
};
