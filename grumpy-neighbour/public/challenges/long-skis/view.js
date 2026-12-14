// Long Skis, browser half: stride marks on the lane, left or right; lamps show each performer's side, the camera's picture is the sensor.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE, WARM } from "../../art/theme.js";
import { cursor, lamps, lane, laneX, LANE, mark, sign } from "../../kit/widgets.js";

const SAY = ["", "left", "right"];

export default {
  id: "long-skis",
  name: "Long Skis",
  hint: () => "I only have the one pair of skis. You will all have to share.",
  how: "A stride mark says left or right. Wave on that side of your picture as it lands. The skis slide when most of you push.",
  button: "PUSH",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    const base = { left: 0, right: 0 };
    let preview = null;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const ready = status === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        const blind = got.picture === "none" || got.picture === "dark" || got.picture === "gone";
        if (ready) {
          if (!preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
          for (const key of ["left", "right"]) {
            const value = got[key] ?? 0;
            base[key] = Math.min(value, base[key] + 0.4);
            if (!hold) io.signal(key, Math.max(0, Math.round(value - base[key])));
          }
        }
        const stand = `so ${io.touch ? "the round button" : "Space"} stands in for it: tap it on each mark.`;
        state.set(!performs ? ""
          : blind ? `Your camera shows no picture, ${stand}`
          : ready ? "Your camera is on. Nothing leaves this device but how much you move on each side."
            : status === "opening" ? "Allow the camera when the browser asks…"
              : `Your camera is off, ${stand}`);
        tally.set(count(cast, mine, (member) => `${[...Array(io.spec.marks.length).keys()].filter((i) => member.slots.credit & (1 << i)).length}/${io.spec.marks.length}`));

        const tick = hold ? 0 : shared.tick;
        lane(surface, layer, { label: "SKIS", colour: GOLD });
        let due = null;
        io.spec.marks.forEach((each, i) => {
          const at = each.t / io.spec.total;
          const slid = (shared.slid & (1 << i)) !== 0;
          const over = !hold && tick > each.t + 13;
          const here = !hold && tick >= each.t - 2 && tick <= each.t + 12;
          const got = mine && (mine.slots.credit & (1 << i)) !== 0;
          if (here && !got) due = each;
          mark(surface, layer, { at, state: slid ? "done" : over ? "past" : "todo", colour: each.side === 1 ? WARM : PINE, time });
          surface.text(layer, { x: laneX(at), y: LANE.y + LANE.h + 18, value: each.side === 1 ? "L" : "R", size: 15, weight: 800, align: "center", baseline: "middle", colour: each.side === 1 ? WARM : PINE, outline: OUTLINE });
        });
        cursor(surface, layer, { at: tick / io.spec.total });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.side > 0 });

        const poses = {};
        for (const member of cast) {
          const lean = member.slots.side;
          poses[member.seat] = { armL: lean === 1 ? -2.4 : -0.3, armR: lean === 2 ? 2.4 : 0.3, bob: lean ? Math.sin((time + member.seat) * 14) * 0.3 : 0 };
        }
        if (hold) return { say: "Wave on the marked side of your picture", poses };
        const next = io.spec.marks.find((each) => each.t + 12 >= tick);
        if (!next) return { say: "The skis are gliding", poses };
        const word = due ? SAY[due.side].toUpperCase() : "READY";
        sign(surface, layer, { text: word, colour: due ? (due.side === 1 ? WARM : PINE) : INK, loud: Boolean(due && mine), time });
        const button = !ready || blind;
        const say = button ? `Push on the ${SAY[(due ?? next).side]} mark` : `Wave on your ${SAY[(due ?? next).side]} side`;
        return { say, key: button ? "act" : undefined, now: Boolean(due && mine), poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
