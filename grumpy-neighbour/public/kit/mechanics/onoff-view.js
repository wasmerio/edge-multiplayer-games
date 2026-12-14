// The browser half of the on-and-off mechanic: gold stretches on the lane, one big word, a live gauge.
import { ON_AT } from "./onoff.js";
import { live, tally as count } from "../panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { cursor, gauge, lamps, lane, sign, stretch } from "../widgets.js";

const DEVICE = { level: "microphone", motion: "camera" };

// `sensor` is the sensor's name and the name of the value it reads. `words` is the challenge's own copy.
export function onoffView({ id, name, hint, how, button, sensor, words, pose }) {
  return {
    id, name, how, button,
    hint: () => hint,

    mount(io) {
      const state = live("line sensor");
      const tally = live("line tally");
      io.panel.replaceChildren(state.node, tally.node);
      const performs = io.role === "cast";
      if (performs) io.sensors.open(sensor);
      let preview = null;

      return {
        frame({ shared, cast, mine, surface, layer, time, hold }) {
          const status = performs ? io.sensors.status(sensor) : "closed";
          const ready = status === "ready";
          const got = ready ? io.sensors.read(sensor) : {};
          if (ready) {
            io.signal(io.def.signals[0], got[sensor] ?? 0);
            if (!preview && (preview = io.sensors.element(sensor))) io.panel.prepend(preview);
          }
          // A camera with no picture measures nothing: the button plays for it, as for one that is off.
          const blind = got.picture === "none" || got.picture === "dark" || got.picture === "gone";
          const stand = `so ${io.touch ? "the round button" : "Space"} stands in for it: hold it to ${words.verb}.`;
          state.set(!performs ? ""
            : blind ? `Your ${DEVICE[sensor]} shows no picture, ${stand}`
            : ready ? `Your ${DEVICE[sensor]} is on. Nothing leaves this device but ${words.measure}.`
              : status === "opening" ? `Allow the ${DEVICE[sensor]} when the browser asks…`
                : `Your ${DEVICE[sensor]} is off, ${stand}`);
          tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

          const total = io.spec.total;
          const on = !hold && shared.on === 1;
          lane(surface, layer, { label: on ? words.on : words.off, colour: on ? GOLD : INK });
          for (const part of io.spec.parts) {
            if (part.on) stretch(surface, layer, { from: part.from / total, to: (part.from + part.len) / total, colour: GOLD, alpha: 0.85 });
          }
          cursor(surface, layer, { at: hold ? 0 : shared.cursor / total });
          if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.level >= ON_AT });
          const shown = mine ?? cast[0];
          if (shown) gauge(surface, layer, { value: shown.slots.level / 255, line: ON_AT / 255, label: mine ? "you" : "" });

          // What each performer does is seen on their caroller.
          const poses = {};
          for (const member of cast) poses[member.seat] = pose(member.slots.level / 255, time + member.seat);
          if (hold || shared.cursor < io.spec.parts[0].len) {
            if (!hold) sign(surface, layer, { text: "READY…", colour: INK });
            return { say: words.rule, poses };
          }
          sign(surface, layer, { text: on ? words.signOn : words.signOff, colour: on ? GOLD : INK, loud: on, time });
          if (!mine) return { say: on ? words.sayOn : words.sayOff, poses };
          if (ready && !blind) return { say: on ? words.sayOn : words.sayOff, now: on, poses };
          return on ? { key: "act", say: words.holdOn, now: true, poses } : { say: words.holdOff, poses };
        },
        unmount() { preview?.remove(); },
      };
    },
  };
}
