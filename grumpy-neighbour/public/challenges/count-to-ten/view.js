// Count to Ten, browser half: cover the camera and count the number on the sign; the lane shows how close you came.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { cursor, lane, mark, sign } from "../../kit/widgets.js";

const SHOW = 60;
const HANDS = { armL: 2.6, armR: 2.6 };

export default {
  id: "count-to-ten",
  name: "Count to Ten",
  hint: () => "Count to ten. No peeking. And no counting fast, I shall know.",
  how: "The sign shows a number. Cover your camera with your hand, count that many seconds in your head, then uncover.",
  button: "COVER",

  mount(io) {
    const state = live("line sensor");
    const result = live("line result");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, result.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    let preview = null;
    let bright = 0;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const got = status === "ready" ? io.sensors.read("motion") : {};
        const blind = got.picture === "none" || got.picture === "gone";
        const usable = status === "ready" && !blind;
        if (usable) {
          const light = got.light ?? 255;
          bright = Math.max(light, bright * 0.999);
          const dark = got.picture === "dark" || light < bright / 3;
          io.signal("cover", dark ? 255 : 0);
          if (!preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        }
        const stand = `${io.touch ? "the round button" : "Space"} covers for it`;
        state.set(!performs ? ""
          : usable ? `Camera on: cover it, or hold ${io.touch ? "the round button" : "Space"}. Only covered or not leaves this device.`
            : status === "opening" ? "Allow the camera when the browser asks…"
              : `Your camera is off, so ${stand}: hold it while you count.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const shown = mine ?? cast[0];
        const seconds = io.spec.rounds[Math.min(shared.round, io.spec.rounds.length - 1)].seconds;
        const into = hold ? 0 : shared.into;
        const open = into >= SHOW;
        const covered = shown?.slots.covered === 1;
        const got10 = shown?.slots.got ?? 0;
        const over = got10 > 0;
        const last = shown?.slots.last ?? 0;
        const target = seconds * 30;
        const measured = got10 * 3;
        result.set(over ? `You counted ${(measured / 30).toFixed(1)} s for ${seconds}.` : "");

        lane(surface, layer, { label: "TIME", colour: over ? GOLD : INK });
        mark(surface, layer, { at: 0.5, state: over ? "shown" : "todo", colour: WARM, time });
        if (over) {
          mark(surface, layer, { at: measured / (2 * target), state: "done", colour: last >= 50 ? GOLD : INK });
          cursor(surface, layer, { at: measured / (2 * target), colour: GOLD });
        }

        const poses = {};
        for (const member of cast) poses[member.seat] = member.slots.covered === 1 ? HANDS : {};
        if (hold || !open) {
          sign(surface, layer, { text: `COUNT TO ${seconds}`, colour: GOLD });
          return { say: `Next: cover the camera and count ${seconds} seconds`, poses };
        }
        if (over) {
          sign(surface, layer, { text: last >= 90 ? "SPOT ON" : last >= 50 ? "CLOSE" : measured > target ? "TOO LONG" : "TOO SHORT", colour: last >= 50 ? GOLD : INK });
          return { say: "Wait for the next number", poses };
        }
        if (covered) {
          sign(surface, layer, { text: "COUNTING…", colour: INK });
          return { key: usable ? undefined : "act", say: `Count ${seconds} seconds in your head, then uncover`, poses };
        }
        sign(surface, layer, { text: mine ? "COVER NOW" : "THEIR TURN", colour: GOLD, loud: Boolean(mine) && into < SHOW + 60, time });
        return { key: usable ? undefined : "act", say: `Cover the camera and count ${seconds}`, now: Boolean(mine), poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
