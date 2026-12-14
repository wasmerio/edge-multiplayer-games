// Owl Post, browser half: the owl's hoots as short and long bars on the lane, your own hoots grow in the row below.
import { HEAD, LISTEN_SLOT } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { LANE, lane, sign } from "../../kit/widgets.js";

const MISS = "#ff6b5e";
const SHORT = 0.3;
const LONG = 0.8;

export default {
  id: "owl-post",
  name: "Owl Post",
  hint: () => "My owl only understands hoots. Short ones and long ones. Mind the difference.",
  how: "The owl hoots a message of short and long hoots. Hoot it back in the same order.",
  button: "HOOT",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    let preview = null;
    const bar = (surface, layer, slot, sw, kind, y, h, colour, alpha) =>
      surface.box(layer, { x: LANE.x + slot * sw + sw * 0.1, y, w: sw * (kind ? LONG : SHORT), h, radius: h / 2, colour, alpha });

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        if (ready) {
          const got = io.sensors.read("level");
          io.signal("hoot", got.raw ?? got.level ?? 0);
          if (!preview && (preview = io.sensors.element("level"))) io.panel.prepend(preview);
        }
        const stand = `so ${io.touch ? "the round button" : "Space"} stands in for it: hold it briefly for a short hoot, longer for a long one.`;
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but how loud you are."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, ${stand}`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const msg = io.spec.msgs[Math.min(shared.msg, io.spec.msgs.length - 1)];
        const n = msg.hoots.length;
        const sw = LANE.w / n;
        const listening = hold || shared.mode === 0;
        lane(surface, layer, { label: listening ? "LISTEN" : "HOOT", colour: listening ? INK : GOLD });
        const shown = mine ?? cast[0];
        const cursor = hold ? 0 : shared.cursor;

        msg.hoots.forEach((kind, i) => {
          const from = HEAD + i * LISTEN_SLOT;
          if (listening) bar(surface, layer, i, sw, kind, LANE.y + 7, LANE.h - 14, GOLD, cursor >= from ? (cursor < from + (kind ? 22 : 8) ? 1 : 0.7) : 0.18);
          else if (!io.spec.hide) bar(surface, layer, i, sw, kind, LANE.y + 7, LANE.h - 14, INK, 0.55);
        });

        let say = "The owl hoots first: listen";
        if (!listening) {
          const slots = shown?.slots;
          const tried = Math.min(n, slots?.tried ?? 0);
          for (let i = 0; i < tried; i++) {
            const right = ((slots.right >> i) & 1) === 1;
            bar(surface, layer, i, sw, right ? msg.hoots[i] : 1 - msg.hoots[i], 132, 14, right ? GOLD : MISS, 1);
          }
          if (slots && slots.len > 0 && tried < n) {
            const grow = slots.len >= 16 ? LONG : Math.max(0.05, (slots.len / 16) * SHORT);
            surface.box(layer, { x: LANE.x + tried * sw + sw * 0.1, y: 132, w: sw * grow, h: 14, radius: 7, colour: INK });
          }
          sign(surface, layer, { text: mine ? "HOOT!" : "THEIR TURN", colour: GOLD, loud: Boolean(mine) && tried < n && shared.cursor < 20, time });
          say = "Hoot the message back: short, long, in order";
        } else if (!hold) {
          sign(surface, layer, { text: "LISTEN", colour: INK });
          say = "Listen: short bar is a short hoot, long bar a long one";
        }
        const poses = {};
        for (const member of cast) poses[member.seat] = { mouth: member.slots.level >= member.slots.line ? 1 : 0 };
        return listening ? { say, poses } : { say, key: ready ? undefined : "act", now: Boolean(mine) && shared.cursor < 20, poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
