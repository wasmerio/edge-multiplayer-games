// Firework Whoosh, browser half: a rocket climbs the lane while the voice slides up, then hush and BANG.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { cursor, gauge, lamps, lane, mark, sign, stretch } from "../../kit/widgets.js";
import { itemAt } from "./rules.js";

export default {
  id: "firework-whoosh",
  name: "Firework Whoosh",
  hint: () => "No fireworks after eight. Oh, all right. Just one.",
  how: "Slide your voice from low to high while the rocket climbs. Go quiet, then shout BANG at the mark.",
  button: "WHEEE",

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
        if (ready && !hold) {
          io.signal("pitch", got.pitch ?? 0);
          io.signal("level", got.raw ?? got.level ?? 0);
        }
        const stand = `so ${io.touch ? "the round button" : "Space"} stands in for it: hold it to climb, tap it for the bang.`;
        state.set(!performs ? "" : ready ? "Your microphone is on. Nothing leaves this device but pitch and loudness."
          : status === "opening" ? "Allow the microphone when the browser asks…" : `Your microphone is off, ${stand}`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const tick = hold ? 0 : shared.cursor;
        const item = itemAt(io.spec, tick) ?? io.spec.items[io.spec.items.length - 1];
        const span = item.judge - item.from;
        const at = (when) => (when - item.from) / span;
        const climbing = !hold && tick >= item.from && tick < item.top;
        const hushing = !hold && tick >= item.top && tick < item.bang;
        const banging = !hold && !item.star && tick >= item.bang - 4 && tick < item.bang + 10;

        lane(surface, layer, { label: item.star ? "FALL" : "WHOOSH", colour: climbing ? GOLD : INK });
        stretch(surface, layer, { from: 0, to: at(item.top), colour: GOLD, alpha: climbing ? 0.85 : 0.4 });
        if (!item.star) mark(surface, layer, { at: at(item.bang), state: tick >= item.bang ? "done" : "todo", colour: WARM, time });
        cursor(surface, layer, { at: hold ? 0 : Math.max(0, at(tick)), colour: climbing ? GOLD : INK });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.level >= 128 });
        const shown = mine ?? cast[0];
        if (shown) gauge(surface, layer, { value: shown.slots.level / 255, line: 0.5, label: mine ? "you" : "" });
        const rise = Math.max(0, Math.min(1, at(tick))) * (item.star ? -1 : 1);
        const rocket = item.star ? 1 + rise : Math.min(1, rise);
        if (!hold && tick >= item.from) surface.disc(layer, { x: 200 + Math.max(0, at(tick)) * 400, y: 150 - (climbing ? rocket * 20 : 20), r: banging ? 18 : 8, colour: banging ? WARM : GOLD, glow: { colour: GOLD, blur: 12 } });

        const poses = {};
        for (const member of cast) poses[member.seat] = { armL: -1 - member.slots.pitch / 100, armR: -1 - member.slots.pitch / 100, mouth: member.slots.level / 255 };
        if (hold || tick < item.from) {
          if (!hold) sign(surface, layer, { text: "READY…", colour: INK });
          return { say: "Get ready: slide your voice up with the rocket", poses };
        }
        if (climbing) {
          sign(surface, layer, { text: item.star ? "SLIDE DOWN" : "WHEEE…", colour: GOLD, loud: true, time });
          return { key: "act", say: item.star ? "Slide your voice from high to low" : "Slide your voice from low to high", now: true, poses };
        }
        if (hushing || item.star) {
          sign(surface, layer, { text: item.star ? "SHH" : "HUSH…", colour: INK });
          return { say: item.star ? "Hush, no bang" : "Hush… wait for the mark", poses };
        }
        sign(surface, layer, { text: "BANG!", colour: WARM, loud: banging, time });
        return { key: "act", say: "Shout BANG on the mark", now: banging, poses };
      },
      unmount() {},
    };
  },
};
