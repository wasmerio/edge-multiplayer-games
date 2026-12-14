// Stamp the Snow, browser half: the path on the lane with its ice, two footprints to press, the next foot as the big word.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { cursor, lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const ICE = "#8fd3ff";
const MISS = "#ff8a5c";
const KEYS = { ArrowLeft: 0, ArrowRight: 1 };
const FEET = ["LEFT", "RIGHT"];

export default {
  id: "stamp-the-snow",
  name: "Stamp the Snow",
  hint: () => "Nobody has cleared my path since the first snow.",
  how: "Tramp to the door: left foot, right foot, as fast as you can. The same foot twice slips. On blue ice, step slowly.",
  button: "STEP",

  mount(io) {
    const performs = io.role === "cast";
    const tally = live("line tally");
    const pads = FEET.map((name) => el("button", "stamp-pad", name));
    const row = el("div", "stamp-pads");
    row.append(...pads);
    io.panel.replaceChildren(...(performs ? [row, tally.node] : [tally.node]));
    const counts = [0, 0];
    let held = true;
    const press = (foot) => { if (!held) counts[foot] = (counts[foot] + 1) & 255; };
    const onKey = (event) => {
      if (!(event.key in KEYS)) return;
      event.preventDefault();
      if (!event.repeat) press(KEYS[event.key]);
    };
    pads.forEach((pad, foot) => pad.addEventListener("pointerdown", (event) => { event.preventDefault(); press(foot); }));
    if (performs) window.addEventListener("keydown", onKey);

    return {
      frame({ cast, mine, surface, layer, time, hold }) {
        held = hold;
        const shown = mine ?? cast[0];
        const pos = shown?.slots.pos ?? 0;
        const frozen = (shown?.slots.frozen ?? 0) > 0;
        const next = shown?.slots.foot === 1 ? 1 : 0;
        const total = io.spec.total;
        if (performs && !hold) { io.signal("left", counts[0]); io.signal("right", counts[1]); }
        pads.forEach((pad, foot) => { pad.dataset.next = String(!hold && foot === next && !frozen); });
        tally.set(count(cast, mine, (member) => `${member.slots.pos}/${total}`));

        lane(surface, layer, { label: "PATH", colour: GOLD });
        if (pos > 0) stretch(surface, layer, { from: 0, to: pos / total, colour: GOLD, alpha: 0.85 });
        io.spec.ice.forEach((on, i) => { if (on) stretch(surface, layer, { from: i / total, to: (i + 1) / total, colour: ICE, alpha: 0.9 }); });
        cursor(surface, layer, { at: pos / total });

        const poses = {};
        for (const member of cast) {
          const left = member.slots.foot === 1;
          poses[member.seat] = { walk: member.slots.pos % 2 ? 1 : 0.5, bob: 0.3, armL: left ? 0.9 : -0.3, armR: left ? -0.3 : 0.9 };
        }
        if (hold) return { say: "Left foot, then right foot, again and again", poses };
        if (pos >= total) {
          sign(surface, layer, { text: "AT THE DOOR!", colour: GOLD });
          return { say: "The path is clear", poses };
        }
        if (frozen) {
          sign(surface, layer, { text: "SLIPPED!", colour: MISS, loud: true, time });
          return { say: "You slipped: wait a moment", poses };
        }
        const ice = io.spec.ice[pos];
        const word = ice ? "SLOW!" : FEET[next];
        sign(surface, layer, { text: word, colour: ice ? ICE : GOLD, loud: !ice && Boolean(mine), time });
        if (!mine) return { say: "They tramp a path to the door", poses };
        const key = io.touch ? `the ${FEET[next].toLowerCase()} footprint` : `the ${FEET[next].toLowerCase()} arrow`;
        return { say: ice ? `Ice: step slowly, ${key}` : `Press ${key}, then the other one`, now: !ice, poses };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
