// Chestnuts Popping, browser half: the lane counts pops in the last two seconds, the gold band is where that count must stay.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { cursor, lamps, lane, sign, stretch } from "../../kit/widgets.js";

const CELLS = 10;

export default {
  id: "chestnuts-popping",
  name: "Chestnuts Popping",
  hint: () => "My chestnuts never pop right. Not too fast, not too slow, hear?",
  how: "Clap to pop a chestnut. The marker counts pops from the last two seconds: keep it inside the gold band.",
  button: "CLAP",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    let last = 0;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        if (ready) {
          last = io.sensors.read("level").claps ?? 0;
          io.signal("claps", last);
        }
        state.set(!performs ? "" : ready ? "Your microphone is on: clap, or press the button. Only the clap count leaves this device."
          : status === "opening" ? "Allow the microphone when the browser asks…"
            : `Your microphone is off, so ${io.touch ? "the round button" : "Space"} claps for you.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pops} pops`));

        const live_ = !hold && shared.cursor >= 30;
        const inBand = live_ && shared.count >= shared.lo && shared.count <= shared.hi;
        lane(surface, layer, { label: "POPS", colour: inBand ? GOLD : INK });
        if (live_) stretch(surface, layer, { from: shared.lo / CELLS, to: (shared.hi + 1) / CELLS, colour: GOLD, alpha: 0.85 });
        cursor(surface, layer, { at: hold ? 0 : (shared.count + 0.5) / CELLS, colour: inBand ? GOLD : INK });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.since < 8 });

        for (let i = 0; i < Math.min(shared.count, 12); i++) {
          surface.disc(layer, { x: 400 + (i - (Math.min(shared.count, 12) - 1) / 2) * 30, y: 238, r: 9, colour: WARM, glow: inBand ? { colour: GOLD, blur: 10 } : undefined });
        }

        const poses = {};
        for (const member of cast) poses[member.seat] = { armL: member.slots.since < 6 ? 2.6 : 0.5, armR: member.slots.since < 6 ? 2.6 : 0.5, bob: member.slots.since < 4 ? 4 : 0 };
        if (hold || !live_) {
          if (!hold) sign(surface, layer, { text: "READY…", colour: INK });
          return { say: "Clap to pop chestnuts: keep the pops inside the gold band", poses };
        }
        const text = inBand ? "JUST RIGHT" : shared.count < shared.lo ? "FASTER!" : "SLOWER!";
        sign(surface, layer, { text, colour: inBand ? GOLD : INK, loud: !inBand, time });
        return { key: "act", say: inBand ? "Keep this pace" : shared.count < shared.lo ? "Too few pops: clap faster" : "Too many pops: clap slower", poses };
      },
      unmount() {},
    };
  },
};
