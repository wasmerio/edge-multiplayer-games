// Gift Workshop, browser half: three stations in a row, the waiting gifts on the shelves between them.
import { CUT, TAP, TIE, WRAP, owns } from "./rules.js";
import { live } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PALETTE } from "../../art/theme.js";
import { sign } from "../../kit/widgets.js";

const BACK = "rgba(8, 12, 28, 0.72)";
const BOX = { y: 84, w: 96, h: 42 };
const CENTRE = [250, 400, 550];
const NAMES = ["CUT", "WRAP", "TIE"];

export default {
  id: "gift-workshop",
  name: "Gift Workshop",
  hint: () => "Cut, wrap, tie. Three jobs and no pile-ups, please.",
  how: "Tap to cut paper, hold to wrap, tap twice to tie. A shelf holds only a few gifts: more fall off.",
  button: "WORK",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const { gifts, shelf } = io.spec;
    // The gift at the wrapping station when this player's hold began: once it has moved on, the hold is done.
    let pressed = 0;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const size = Math.max(1, cast.length);
        const me = mine ? cast.indexOf(mine) : -1;
        const a = [shared.a0, shared.a1].filter(Boolean);
        const b = [shared.b0, shared.b1].filter(Boolean);
        const knot = b.length ? gifts[b[0] - 1].knot : 2;
        const need = (a.length ? gifts[a[0] - 1] : gifts[0]).wrap;
        const mineAt = (station) => (me < 0 ? true : owns(size, me, station));
        const open = [
          shared.next < gifts.length && a.length < shelf,
          a.length > 0 && b.length < shelf,
          b.length > 0,
        ];
        const job = mineAt(TIE) && open[TIE] ? TIE : mineAt(WRAP) && open[WRAP] ? WRAP : mineAt(CUT) && open[CUT] ? CUT : -1;
        tally.set(`Made ${shared.made}/${gifts.length} · Dropped ${shared.lost} · ${Math.ceil(shared.left / 30)}s left`);

        const poses = {};
        let wrapping = 0;
        cast.forEach((member, j) => {
          const held = member.slots.held;
          if (owns(size, j, WRAP)) wrapping = Math.max(wrapping, held);
          poses[member.seat] = { armR: held > 0 ? 1.5 : member.slots.taps > 0 ? 0.9 : 0.25, armL: held > TAP ? 1.5 : 0.25, bob: held > TAP ? Math.abs(Math.sin(time * 10)) * 3 : 0 };
        });

        NAMES.forEach((name, station) => {
          const x = CENTRE[station] - BOX.w / 2;
          const lit = !hold && job === station && me >= 0;
          const worker = size > 1 ? cast.find((_, j) => owns(size, j, station)) : null;
          const gesture = station === CUT ? "tap" : station === WRAP ? "hold" : knot === 3 ? "tap tap tap" : "tap tap";
          surface.box(layer, { x, y: BOX.y, w: BOX.w, h: BOX.h, radius: 12, colour: BACK });
          if (station === WRAP && wrapping > TAP) surface.box(layer, { x: x + 4, y: BOX.y + 4, w: Math.max(8, (BOX.w - 8) * Math.min(1, wrapping / need)), h: BOX.h - 8, radius: 9, colour: GOLD, alpha: 0.55 });
          surface.box(layer, { x, y: BOX.y, w: BOX.w, h: BOX.h, radius: 12, colour: lit ? GOLD : INK, stroke: lit ? 4 : 2, alpha: lit ? 1 : 0.7 });
          surface.text(layer, { x: CENTRE[station], y: BOX.y + BOX.h / 2, value: name, size: 18, weight: 800, align: "center", baseline: "middle", colour: lit ? GOLD : INK, outline: OUTLINE });
          surface.text(layer, { x: CENTRE[station], y: BOX.y + BOX.h + 7, value: worker ? `${worker.name}: ${gesture}` : gesture, size: 13, weight: 700, align: "center", baseline: "top", colour: worker?.colour ?? INK, outline: OUTLINE });
        });
        // The gift nearest the next station is the next one to be worked on.
        [a, b].forEach((waiting, row) => waiting.forEach((gift, k) => {
          const x = CENTRE[row] + BOX.w / 2 + 31 - k * 25;
          const colour = PALETTE[gifts[gift - 1].hue];
          if (row === 0) { surface.box(layer, { x, y: BOX.y + 15, w: 20, h: 12, radius: 2, colour }); return; }
          surface.box(layer, { x, y: BOX.y + 11, w: 20, h: 20, radius: 3, colour });
          surface.box(layer, { x: x + 8, y: BOX.y + 11, w: 4, h: 20, colour: INK });
        }));
        surface.text(layer, { x: CENTRE[CUT] - BOX.w / 2 - 8, y: BOX.y + BOX.h / 2, value: `${gifts.length - shared.next}×`, size: 16, weight: 800, align: "right", baseline: "middle", colour: INK, outline: OUTLINE });
        surface.text(layer, { x: CENTRE[TIE] + BOX.w / 2 + 8, y: BOX.y + BOX.h / 2, value: `✓${shared.made}`, size: 16, weight: 800, align: "left", baseline: "middle", colour: GOLD, outline: OUTLINE });

        if (hold) return { say: "Tap to cut, hold to wrap, tap twice to tie", poses };
        if (shared.made + shared.lost >= gifts.length) {
          sign(surface, layer, { text: shared.lost ? "ORDER OUT" : "ALL DONE!", colour: GOLD });
          return { say: "The order is out", poses };
        }
        if (me < 0) {
          sign(surface, layer, { text: job < 0 ? "…" : NAMES[job], colour: INK });
          return { say: "They cut, wrap and tie the gifts", poses };
        }
        const held = mine.slots.held;
        if (held === 0) pressed = 0;
        else if (!pressed) pressed = shared.a0;
        if (held > TAP && mineAt(WRAP)) {
          const full = pressed !== 0 && shared.a0 !== pressed;
          sign(surface, layer, { text: full ? "LET GO" : "HOLD…", colour: GOLD, loud: !full, time });
          return { key: "act", say: full ? "Wrapped: let go" : "Keep holding until the bar is full", now: !full, poses };
        }
        if (job === CUT && mine.slots.taps > 0) {
          sign(surface, layer, { text: "SNIP…", colour: INK });
          return { key: "act", say: "Cutting the paper…", poses };
        }
        if (job < 0) {
          sign(surface, layer, { text: "WAIT", colour: INK });
          return { say: mineAt(CUT) && shared.next < gifts.length ? "Wait: the shelf is full" : "Wait for a gift to reach your station", poses };
        }
        const text = job === CUT ? "TAP" : job === WRAP ? "HOLD" : knot === 3 ? "TAP TAP TAP" : "TAP TAP";
        const say = job === CUT ? "Cut paper: tap once"
          : job === WRAP ? "Wrap it: hold until the bar is full"
            : knot === 3 ? "Tie a bow: tap three times, quickly" : "Tie it: tap twice, quickly";
        sign(surface, layer, { text, colour: GOLD, loud: true, time });
        return { key: "act", say, now: true, poses };
      },
      unmount() {},
    };
  },
};
