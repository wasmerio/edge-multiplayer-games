// Cuckoo Clock, browser half: a clock shows the hour, a row of doors fills with each cuckoo, a gauge follows the voice.
import { live, tally as count } from "../../kit/panel.js";
import { DISPLAY, GOLD, INK, OUTLINE } from "../../art/theme.js";
import { cursor, gauge, lane, mark, stretch } from "../../kit/widgets.js";

const CLOCK = { x: 335, y: 215, r: 46 };
const TAU = Math.PI * 2;
const angle = (hour) => -Math.PI / 2 + (hour / 12) * TAU;

export default {
  id: "cuckoo-clock",
  name: "Cuckoo Clock",
  hint: () => "My cuckoo flew south. The clock still needs someone to sing the hours.",
  how: "The clock shows an hour. Sing cu-ckoo, a high note then a lower one, once for every hour.",
  button: "CUCKOO",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        const got = ready ? io.sensors.read("level") : {};
        if (ready) io.signal("pitch", got.pitch ?? 0);
        const stand = `so ${io.touch ? "the round button" : "Space"} stands in: press it once for the high note, again for the low one.`;
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but your pitch."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, ${stand}`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const clock = io.spec.clocks[Math.min(shared.clock, io.spec.clocks.length - 1)];
        const shown = mine ?? cast[0];
        const singing = !hold && shared.cursor >= clock.lead && shared.cursor < clock.span - 8;
        const sung = hold ? 0 : shown?.slots.count ?? 0;

        lane(surface, layer, { label: "DOORS", colour: singing ? GOLD : INK });
        stretch(surface, layer, { from: 0, to: 1, colour: GOLD, alpha: 0.12 });
        const slots = io.spec.level >= 2 ? 8 : clock.hours;
        for (let i = 0; i < slots; i++) if (io.spec.level < 2 || i < sung) mark(surface, layer, { at: (i + 0.5) / slots, state: i < sung ? "done" : "todo", time });
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / clock.span });

        // The clock: a face with numerals from level 2, digits only in the practice and level 1, none at level 3.
        surface.disc(layer, { x: CLOCK.x, y: CLOCK.y, r: CLOCK.r, colour: "rgba(244, 233, 205, 0.92)" });
        surface.disc(layer, { x: CLOCK.x, y: CLOCK.y, r: CLOCK.r, colour: GOLD, stroke: 5 });
        const level = io.spec.level;
        if (level === 2) for (let h = 1; h <= 12; h++) surface.text(layer, { x: CLOCK.x + Math.cos(angle(h)) * (CLOCK.r - 12), y: CLOCK.y + Math.sin(angle(h)) * (CLOCK.r - 12), value: String(h), size: 11, weight: 800, align: "center", baseline: "middle", colour: "#2a2418" });
        const to = { x: CLOCK.x + Math.cos(angle(clock.hours)) * (CLOCK.r - 14), y: CLOCK.y + Math.sin(angle(clock.hours)) * (CLOCK.r - 14) };
        surface.trail(layer, { x: CLOCK.x, y: CLOCK.y }, to, { colour: "#2a2418", width: 6 });
        surface.trail(layer, { x: CLOCK.x, y: CLOCK.y }, { x: CLOCK.x, y: CLOCK.y - CLOCK.r + 8 }, { colour: "#2a2418", width: 3 });
        if (level < 2) surface.text(layer, { x: CLOCK.x, y: CLOCK.y + CLOCK.r + 22, value: `${clock.hours} o'clock`, size: 24, weight: 900, family: DISPLAY, align: "center", baseline: "middle", colour: INK, outline: OUTLINE });

        const known = io.spec.level < 2;
        const word = hold ? "READY…" : !singing ? "LISTEN" : known && sung >= clock.hours ? "THAT IS IT" : "CU-CKOO!";
        surface.text(layer, { x: 500, y: 190, value: word, size: singing ? 40 + Math.sin(time * 10) * 3 : 36, weight: 900, family: DISPLAY, align: "center", baseline: "middle", colour: singing ? GOLD : INK, outline: { colour: "rgba(8, 12, 28, 0.9)", width: 8 } });
        if (shown) gauge(surface, layer, { value: shown.slots.pitch / 140, line: 0.05, label: mine ? "pitch" : "" });

        const poses = {};
        for (const member of cast) poses[member.seat] = { mouth: member.slots.pitch > 0 ? 0.9 : 0, bob: Math.sin((time + member.seat) * 8) * 0.1 };
        const say = hold ? `Sing cu-ckoo once for every hour on the clock`
          : singing && known && sung >= clock.hours ? "That is the right number: stop singing"
          : singing ? `Sing cu-ckoo: a high note, then a lower one (${known ? `${sung} of ${clock.hours}` : `${sung} so far`})`
            : "Look at the clock and count the hours";
        return singing && mine && !ready ? { key: "act", say, now: true, poses } : { say, now: singing && Boolean(mine), poses };
      },
      unmount() {},
    };
  },
};
