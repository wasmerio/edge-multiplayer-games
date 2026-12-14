// Star Jumps, browser half: a string of bulbs on the lane, one lit per jump, and a gauge with the peak line.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { gauge, lamps, lane, mark, sign } from "../../kit/widgets.js";
import { PEAK } from "./rules.js";

export default {
  id: "star-jumps",
  name: "Star Jumps",
  hint: () => "My fairy lights went out. They run on star jumps. Do not ask why.",
  how: "Each big star jump lights one bulb. Jump, land, stand still for a blink, then jump again.",
  button: "JUMP",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    let preview = null;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const ready = status === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        if (ready) {
          io.signal("centre", got.centre ?? 0);
          if (!preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        }
        const blind = got.picture === "none" || got.picture === "dark" || got.picture === "gone";
        const stand = `so ${io.touch ? "the round button" : "Space"} stands in for it: press it for each jump.`;
        state.set(!performs ? ""
          : blind ? `Your camera shows no picture, ${stand}`
          : ready ? "Your camera is on. Nothing leaves this device but how much you move."
            : status === "opening" ? "Allow the camera when the browser asks…"
              : `Your camera is off, ${stand}`);
        tally.set(count(cast, mine, (member) => `${member.slots.jumps}/${io.spec.bulbs}`));

        const shown = mine ?? cast[0];
        const lit = shown ? shown.slots.jumps : 0;
        const up = !hold && shown?.slots.up === 1;
        lane(surface, layer, { label: "BULBS", colour: lit >= io.spec.bulbs ? GOLD : INK });
        for (let i = 0; i < io.spec.bulbs; i++) mark(surface, layer, { at: (i + 0.5) / io.spec.bulbs, state: i < lit ? "done" : "todo", colour: i < lit ? GOLD : WARM, time });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.level >= PEAK });
        if (shown) gauge(surface, layer, { value: shown.slots.level / 255, line: PEAK / 255, label: mine ? "you" : "" });

        const poses = {};
        for (const member of cast) {
          const high = member.slots.level / 255;
          poses[member.seat] = { armL: -0.3 - high * 2.4, armR: 0.3 + high * 2.4, bob: high * 0.6, mouth: high };
        }
        if (hold || shared.cursor < 15) {
          if (!hold) sign(surface, layer, { text: "READY…", colour: INK });
          return { say: "Jump big, land, stand still, jump again", poses };
        }
        const settling = shown && shown.slots.still < io.spec.still && !up;
        sign(surface, layer, { text: up ? "LAND!" : settling ? "STILL…" : "JUMP!", colour: up || !settling ? GOLD : INK, loud: !up && !settling && Boolean(mine), time });
        if (!mine) return { say: "Watch them jump, one bulb each", poses };
        return { key: "act", say: up ? "Land now" : settling ? "Stand still for a blink" : "Star jump, as big as you can", now: !up && !settling, poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
