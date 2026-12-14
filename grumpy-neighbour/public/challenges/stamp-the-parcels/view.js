// Stamp the Parcels, browser half: a row of parcels with numbers, the stamps you clap land on the next one.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const BOX = 84;
const GAP = 22;

export default {
  id: "stamp-the-parcels",
  name: "Stamp the Parcels",
  hint: () => "These parcels want stamping. Count them out, mind: not one stamp too many.",
  how: "Clap the number on each parcel, then pause before the next. A wrong row starts again.",
  button: "CLAP",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    let lastClaps = -1;
    let lastCur = 0;
    let pulse = 0;
    let flash = 0;

    return {
      frame({ cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        if (ready) {
          const claps = io.sensors.read("level").claps ?? 0;
          if (!hold) io.signal("claps", claps);
          if (lastClaps >= 0 && claps !== lastClaps) pulse = 0.18;
          lastClaps = claps;
        }
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but how many claps it heard."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, so ${io.touch ? "the round button" : "Space"} stands in for it: press once per stamp.`);

        const shown = mine ?? cast[0];
        const slots = shown?.slots ?? { row: 0, cur: 0, groups: 0, mask: 0, left: 0, tries: 0 };
        const rows = io.spec.rows;
        const finished = slots.row >= rows.length;
        const row = rows[Math.min(slots.row, rows.length - 1)];
        tally.set(count(cast, mine, (member) => `row ${Math.min(member.slots.row + 1, rows.length)}/${rows.length}`));

        if (slots.cur > lastCur) { pulse = 0.18; if (slots.cur > (row.nums[slots.groups] ?? 0)) flash = 0.4; }
        lastCur = slots.cur;
        pulse = Math.max(0, pulse - dt);
        flash = Math.max(0, flash - dt);

        lane(surface, layer, { label: `ROW ${Math.min(slots.row + 1, rows.length)}/${rows.length}`, colour: GOLD });
        if (!finished && !hold && slots.left > 0) stretch(surface, layer, { from: 0, to: Math.min(1, slots.left * 2 / row.budget), colour: GOLD, alpha: 0.5 });

        const inTry = slots.cur > 0 || slots.groups > 0;
        const hidden = io.spec.hide && inTry;
        const width = row.nums.length * BOX + (row.nums.length - 1) * GAP;
        const left = 400 - width / 2;
        row.nums.forEach((number, i) => {
          const x = left + i * (BOX + GAP);
          const active = !finished && i === slots.groups;
          const right = (slots.mask & (1 << i)) !== 0 && i < slots.groups;
          const wrong = i < slots.groups && !right;
          const colour = right ? GOLD : wrong ? MISS : active ? GOLD : INK;
          surface.box(layer, { x, y: 214, w: BOX, h: 56, radius: 10, colour: "rgba(8, 12, 28, 0.72)" });
          surface.box(layer, { x, y: 214, w: BOX, h: 56, radius: 10, colour, stroke: active ? 4 : 2, alpha: active || right ? 1 : 0.6 });
          const text = hidden && !right ? "?" : String(number);
          surface.text(layer, { x: x + BOX / 2, y: 242 - (active ? pulse * 30 : 0), value: text, size: 36, weight: 900, align: "center", baseline: "middle", colour, outline: OUTLINE });
          if (active && slots.cur > 0) {
            for (let k = 0; k < Math.min(slots.cur, 8); k++) surface.disc(layer, { x: x + 12 + (k * (BOX - 24)) / 7, y: 282, r: 5, colour: flash > 0 ? MISS : GOLD });
          }
        });

        const poses = {};
        for (const member of cast) {
          const spread = member === shown && pulse > 0 ? 0.9 : 1.5;
          poses[member.seat] = { armL: spread, armR: spread, bob: member === shown && pulse > 0 ? 6 : 0 };
        }

        if (finished) {
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "All the parcels are stamped", poses };
        }
        if (hold) return { say: "Clap as many stamps as the number on the parcel, then pause", poses };
        if (!mine) {
          sign(surface, layer, { text: slots.cur > 0 ? String(slots.cur) : "STAMP", colour: INK });
          return { say: "They clap out the stamps", poses };
        }
        const word = slots.cur > 0 ? String(slots.cur) : "CLAP!";
        sign(surface, layer, { text: word, colour: flash > 0 ? MISS : GOLD, loud: slots.cur === 0, time });
        const aim = row.nums[slots.groups];
        return { key: "act", say: slots.tries > 0 && !inTry ? `Again: ${aim} stamp${aim === 1 ? "" : "s"} on the first parcel` : `Clap ${aim ?? 0} stamp${aim === 1 ? "" : "s"}, then pause`, now: !inTry, poses };
      },
      unmount() {},
    };
  },
};
