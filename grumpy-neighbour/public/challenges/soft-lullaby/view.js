// Soft Lullaby, browser half: the lane shows where the band goes, the meter shows the band and your hum in it.
import { offsetAt } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";
import { cursor, lane, LANE, laneX, sign } from "../../kit/widgets.js";

const LOUD = "#ff8a5c";
const BACK = "rgba(8, 12, 28, 0.72)";
const METER = { x: 628, y: 146, w: 34, h: 130 };
const meterY = (value) => METER.y + METER.h - 3 - (Math.max(0, Math.min(255, value)) / 255) * (METER.h - 6);

// The band and the level in it: the widgets' gauge has a line to cross, this has a band to stay in.
function meter(surface, layer, { level, middle, half, inside, forming, label }) {
  surface.box(layer, { ...METER, radius: 8, colour: BACK });
  const top = meterY(middle + half);
  surface.box(layer, { x: METER.x + 3, y: top, w: METER.w - 6, h: meterY(middle - half) - top, radius: 5, colour: GOLD, alpha: forming ? 0.3 : 0.6 });
  surface.box(layer, { ...METER, radius: 8, colour: INK, stroke: 2, alpha: 0.8 });
  const y = meterY(level);
  const colour = inside || forming ? INK : LOUD;
  surface.trail(layer, { x: METER.x - 7, y }, { x: METER.x + METER.w + 7, y }, { colour, width: 4 });
  surface.disc(layer, { x: METER.x + METER.w / 2, y, r: 6, colour });
  if (label) surface.text(layer, { x: METER.x + METER.w / 2, y: METER.y + METER.h + 8, value: label, size: 12, weight: 700, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
}

export default {
  id: "soft-lullaby",
  name: "Soft Lullaby",
  hint: () => "Shh! The baby just fell asleep. Sing if you must, but softly.",
  how: "Hum one soft note: a gold band forms around it. Keep your hum inside the band, louder or softer as it moves.",
  button: "HUM",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    const { spec } = io;
    const opened = spec.lead + spec.hum;
    let floor = 0;
    let smooth = 0;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        const tick = hold ? 0 : shared.cursor;
        if (ready) {
          const got = io.sensors.read("level");
          const raw = got.raw ?? got.level ?? 0;
          // The room's own noise, learnt in the silent lead-in, does not count as humming.
          if (hold || tick < spec.lead) floor = Math.min(80, floor + (raw - floor) * Math.min(1, dt * 5));
          smooth += (Math.max(0, raw - floor) - smooth) * Math.min(1, dt * 8);
          if (!hold) io.signal("hum", Math.round(Math.max(0, Math.min(255, smooth))));
        }
        const button = io.touch ? "the round button" : "Space";
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but how loud you hum."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, so ${button} stands in: hold it to hum louder, let go to hum softer.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}% in the band`));

        const shown = mine ?? cast[0];
        const level = hold ? 0 : shown?.slots.level ?? 0;
        const middle = (hold ? spec.lo : shown?.slots.base || spec.lo) + offsetAt(spec, tick);
        const forming = tick < opened;
        const inside = shown?.slots.in === 1;

        lane(surface, layer, { label: "BAND", colour: GOLD });
        surface.box(layer, { x: laneX(spec.lead / spec.total), y: LANE.y + LANE.h - 16, w: laneX(opened / spec.total) - laneX(spec.lead / spec.total) - 3, h: 10, radius: 5, colour: INK, alpha: 0.45 });
        for (const part of spec.parts) {
          const x = laneX(part.from / spec.total);
          surface.box(layer, { x, y: LANE.y + LANE.h - 16 - part.h * 10, w: laneX((part.from + part.len) / spec.total) - x - 3, h: 10, radius: 5, colour: GOLD });
        }
        cursor(surface, layer, { at: tick / spec.total });
        if (shown) meter(surface, layer, { level, middle, half: spec.half, inside, forming, label: mine ? "you" : "" });

        const poses = {};
        for (const member of cast) {
          const loud = (member.slots.level ?? 0) / 255;
          poses[member.seat] = { mouth: Math.min(1, loud * 2.2), bob: loud > 0.08 ? Math.sin((time + member.seat) * 3) * 2 : 0, armL: 0.2 + loud * 0.5, armR: 0.2 + loud * 0.5 };
        }
        if (hold) return { say: "Hum one soft note, then keep it inside the gold band", poses };
        if (tick < spec.lead) {
          sign(surface, layer, { text: "SHH…", colour: INK });
          return { say: "Quiet first: the band forms on your first hum", poses };
        }
        const byButton = Boolean(mine) && !ready;
        if (forming) {
          sign(surface, layer, { text: "HUM", colour: GOLD, loud: Boolean(mine), time });
          if (!mine) return { say: "They hum one soft note", poses };
          return byButton ? { key: "act", say: "Hold to hum one soft note", now: true, poses } : { say: "Hum one soft note and hold it", now: true, poses };
        }
        const low = !inside && level < middle;
        sign(surface, layer, { text: inside ? "LOVELY" : low ? "LOUDER" : "SOFTER", colour: inside ? GOLD : LOUD, loud: !inside && Boolean(mine), time });
        if (!mine) return { say: "They hum to stay inside the gold band", poses };
        if (byButton) return { key: "act", say: inside ? "Tap gently to stay inside the band" : low ? "Hold to hum louder" : "Let go to hum softer", now: low, poses };
        return { say: inside ? "Keep your hum inside the gold band" : low ? "Hum a little louder" : "Softer! You will wake the baby", now: !inside, poses };
      },
      unmount() {},
    };
  },
};
