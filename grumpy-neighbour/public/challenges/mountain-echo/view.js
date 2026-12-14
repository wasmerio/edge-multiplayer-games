// Mountain Echo, browser half: one mark per HO on the lane, the gauge shows the last HO as the line to stay under.
import { MARGIN, MIN } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { gauge, lane, mark, sign } from "../../kit/widgets.js";

const OVER = "#ff8a5c";
// Where a level sits on the widget's gauge.
const gaugeY = (level) => 267 - (level / 255) * 114;

export default {
  id: "mountain-echo",
  name: "Mountain Echo",
  hint: () => "The valley echoes better than you lot. Prove me wrong.",
  how: "Shout HO, then be your own echo: every HO a little quieter than the one before. A louder HO starts again.",
  button: "HO",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    const { target, aims } = io.spec;
    const key = io.touch ? "the round button" : "Space";

    return {
      frame({ cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        if (ready && !hold) io.signal("level", io.sensors.read("level").level ?? 0);
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but how loud you are."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, so ${key} stands in for it: a longer hold is a louder HO.`);
        tally.set(count(cast, mine, (member) => `${member.slots.best}/${target} HOs`));

        const shown = mine ?? cast[0];
        const slots = shown?.slots ?? { level: 0, last: 0, chain: 0, best: 0 };
        const chain = hold ? 0 : slots.chain;
        const won = !hold && slots.best >= target;
        lane(surface, layer, { label: "ECHO", colour: GOLD });
        for (let i = 0; i < target; i++) {
          mark(surface, layer, { at: (i + 0.5) / target, state: i < chain || won ? "done" : i === chain ? "todo" : "wait", time });
        }
        // The first HO has to clear the low line, every echo has to stay under the last HO.
        const first = chain === 0;
        gauge(surface, layer, { value: slots.level / 255, line: (first ? MIN : Math.max(0, slots.last - MARGIN)) / 255, colour: first ? GOLD : OVER, label: first ? "shout" : "stay under" });
        if (io.spec.level === 0) aims.forEach((aim, i) => {
          const next = i === chain && !won;
          surface.disc(layer, { x: 616, y: gaugeY(aim), r: next ? 6 : 4, colour: next ? GOLD : INK, alpha: next ? 1 : 0.5 });
        });

        const level = slots.level / 255;
        const poses = {};
        for (const member of cast) {
          const loud = member.slots.level / 255;
          poses[member.seat] = { mouth: Math.min(1, loud * 1.6), armL: 0.3 + loud * 1.3, armR: 0.3 + loud * 1.3, bob: loud > 0.6 ? 4 : 0 };
        }
        const button = performs && !ready && status !== "opening";
        if (hold) {
          sign(surface, layer, { text: "READY…", colour: INK });
          return { say: "Shout HO, then echo it: each HO quieter than the last", poses };
        }
        if (won) {
          sign(surface, layer, { text: "ECHO!", colour: GOLD });
          return { say: "The mountain answers: a fine echo", poses };
        }
        const quiet = level < MIN / 255;
        sign(surface, layer, { text: first ? "HO!" : `ho… ${chain}/${target}`, colour: first ? GOLD : INK, loud: first && Boolean(mine) && quiet, time });
        if (!mine) return { say: first ? "They shout a loud HO" : "They echo it: each HO quieter", poses };
        if (button) return { key: "act", say: first ? `Hold ${key} long for a loud HO` : "Hold a little shorter: a quieter HO", now: quiet, poses };
        return { say: first ? "Shout a loud HO!" : "Now a quieter HO: stay under the line", now: quiet, poses };
      },
      unmount() {},
    };
  },
};
