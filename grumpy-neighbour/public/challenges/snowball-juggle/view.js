// Snowball Juggle, browser half: snowballs fall over four columns; a wave in the ball's column bats it back up.
import { el, live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";

const X0 = 220;
const COL = 90;
const TOP = 96;
const GROUND = 296;
const BACK = "rgba(8, 12, 28, 0.72)";
const COLUMNS = 4;

export default {
  id: "snowball-juggle",
  name: "Snowball Juggle",
  hint: () => "That snowball is my last one. It does not touch the ground.",
  how: "A snowball falls. Wave your hand under it, in its column, to bat it back up. Do not let it land.",
  button: "WAVE",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    const held = new Array(COLUMNS).fill(0);
    let preview = null;
    if (performs) {
      const pads = el("div", "pads");
      for (let c = 0; c < COLUMNS; c++) {
        const pad = el("button", "pad", String(c + 1));
        const set = (value) => () => { held[c] = value; };
        pad.addEventListener("pointerdown", set(255));
        for (const name of ["pointerup", "pointerleave", "pointercancel"]) pad.addEventListener(name, set(0));
        pads.append(pad);
      }
      pads.style.cssText = "display:flex;gap:8px;justify-content:center";
      for (const pad of pads.children) pad.style.cssText = "flex:1;min-height:56px;font-size:20px;touch-action:none";
      io.panel.append(pads);
    }

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const ready = status === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        const zones = got.zones ?? [];
        if (performs && !hold) {
          for (let c = 0; c < COLUMNS; c++) io.signal(`z${c}`, Math.max(held[c], ready ? Math.max(zones[4 + c] ?? 0, zones[8 + c] ?? 0) : 0));
        }
        if (ready && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        state.set(!performs ? ""
          : ready ? "Your camera is on. Nothing leaves this device but how much each part of the picture moves."
            : status === "opening" ? "Allow the camera when the browser asks…"
              : "Your camera is off: tap the numbered pads under the snowball's column instead.");
        tally.set(count(cast, mine, (member) => `${member.slots.hits} batted, ${member.slots.drops} dropped`));

        const tick = hold ? 0 : shared.cursor;
        surface.box(layer, { x: X0, y: TOP - 10, w: COL * COLUMNS, h: GROUND - TOP + 24, radius: 12, colour: BACK });
        for (let c = 0; c < COLUMNS; c++) {
          if (c) surface.trail(layer, { x: X0 + c * COL, y: TOP - 10 }, { x: X0 + c * COL, y: GROUND + 14 }, { colour: INK, width: 1 });
        }
        surface.box(layer, { x: X0, y: GROUND + 14, w: COL * COLUMNS, h: 6, radius: 3, colour: INK, alpha: 0.8 });

        const { fall, band } = io.spec;
        const bandTop = GROUND - (band / fall) * (GROUND - TOP);
        surface.box(layer, { x: X0 + 4, y: bandTop, w: COL * COLUMNS - 8, h: GROUND - bandTop, radius: 8, colour: GOLD, alpha: 0.14 });

        let now = false;
        let target = null;
        io.spec.balls.forEach((ball, i) => {
          const t = tick - ball.start;
          if (t < 0 || t > fall + 40) return;
          const batted = (shared.got & (1 << i)) !== 0;
          const lost = (shared.lost & (1 << i)) !== 0;
          const base = X0 + (ball.col + 0.5) * COL;
          if (t <= fall && !batted) {
            const x = base + ball.drift * COL * (1 - t / fall);
            const y = TOP + (t / fall) * (GROUND - TOP);
            surface.disc(layer, { x, y, r: 16, colour: "#f4f8ff", glow: { colour: "#bfe0ff", blur: 12 } });
            if (y >= bandTop) { now = true; target = ball.col; }
          } else if (batted) {
            const up = Math.min(1, Math.max(0, (t - (fall - band)) / 24));
            surface.disc(layer, { x: base, y: GROUND - up * (GROUND - TOP), r: 16, colour: GOLD, alpha: 1 - up * 0.8 });
          } else if (lost) {
            surface.disc(layer, { x: base, y: GROUND, r: 14, colour: "#f4f8ff", alpha: Math.max(0.1, 1 - (t - fall) / 40) });
          }
        });
        if (now && target !== null) surface.box(layer, { x: X0 + target * COL + 4, y: TOP - 6, w: COL - 8, h: GROUND - TOP + 14, radius: 8, colour: GOLD, stroke: 3, alpha: 0.85 });
        surface.text(layer, { x: 400, y: 338, value: "BAT IT UP", size: 16, weight: 800, align: "center", baseline: "middle", colour: now ? GOLD : INK, outline: OUTLINE });

        const poses = {};
        for (const member of cast) poses[member.seat] = { armL: now ? -2.6 + Math.sin(time * 14) * 0.5 : -0.3, armR: now ? -2.6 - Math.sin(time * 14) * 0.5 : 0.3 };
        const say = "Wave in the snowball's column when it is low";
        return { say, now: Boolean(mine) && now, poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
