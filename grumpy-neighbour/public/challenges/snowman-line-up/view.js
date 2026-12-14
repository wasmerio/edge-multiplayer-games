// Snowman Line-Up, browser half: your snowman against the door's bricks, and the row the presses build.
import { live } from "../../kit/panel.js";
import { DARK, GOLD, INK, OUTLINE, SNOW, SNOW_SHADE, WARM, WOOD } from "../../art/theme.js";
import { cursor, lane, mark, sign } from "../../kit/widgets.js";

const GROUND = 410;
const BRICK = 6;
const DOOR = { x: 230, w: 64, bricks: 24 };

export default {
  id: "snowman-line-up",
  name: "Snowman Line-Up",
  hint: () => "He likes his snowmen in a tidy row, small to tall.",
  how: "Count your snowman's bricks on the door and say it aloud. Press when everyone shorter has gone.",
  button: "STEP IN",

  mount(io) {
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const rounds = io.spec.rounds;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const index = Math.min(shared.round, rounds.length - 1);
        const round = rounds[index];
        const rt = hold ? 0 : shared.t;
        const me = mine ?? cast[0];
        const h = me?.slots.h ?? 0;
        tally.set(`Round ${index + 1}/${rounds.length} · in order ${me?.slots.ok ?? 0}/${rounds.length}`);

        lane(surface, layer, { label: "LINE", colour: INK });
        round.neighbours.forEach((n) => mark(surface, layer, { at: n.at / round.len, state: rt >= n.at ? "shown" : "todo", colour: WARM, time }));
        cast.forEach((member) => {
          if (member.slots.flag) mark(surface, layer, { at: member.slots.at / round.len, state: member.slots.flag === 1 ? "done" : "past", colour: member.colour });
        });
        cursor(surface, layer, { at: rt / round.len, colour: GOLD });

        const top = GROUND - DOOR.bricks * BRICK;
        surface.box(layer, { x: DOOR.x, y: top, w: DOOR.w, h: DOOR.bricks * BRICK, radius: 6, colour: WOOD });
        for (let b = 1; b <= DOOR.bricks; b++) {
          const y = GROUND - b * BRICK;
          surface.trail(layer, { x: DOOR.x, y }, { x: DOOR.x + (b % 2 ? 12 : 22), y }, { colour: INK, width: b % 2 ? 1 : 2, alpha: 0.7 });
          if (b % 2 === 0) surface.text(layer, { x: DOOR.x - 6, y, value: String(b), size: 11, weight: 700, align: "right", baseline: "middle", colour: INK, outline: OUTLINE });
        }
        surface.disc(layer, { x: DOOR.x + DOOR.w - 12, y: GROUND - 70, r: 5, colour: GOLD });

        if (h > 0) {
          const total = h * BRICK;
          const r = total / 4.6;
          const x = DOOR.x + DOOR.w + 50;
          let y = GROUND;
          [1, 0.75, 0.55].forEach((part) => { y -= r * part; surface.disc(layer, { x, y, r: r * part + 3, colour: DARK }); surface.disc(layer, { x, y, r: r * part, colour: SNOW }); y -= r * part; });
          surface.trail(layer, { x: x - r, y: GROUND - total }, { x: x + r, y: GROUND - total }, { colour: GOLD, width: 2 });
          surface.disc(layer, { x: x - r * 0.2, y: GROUND - total + r * 0.5, r: 2, colour: DARK });
          surface.disc(layer, { x: x + r * 0.2, y: GROUND - total + r * 0.5, r: 2, colour: DARK });
        }

        const row = [
          ...round.neighbours.filter((n) => rt >= n.at).map((n) => ({ h: n.h, at: n.at, colour: WARM })),
          ...cast.filter((member) => member.slots.flag).map((member) => ({ h: member.slots.h, at: member.slots.at, colour: member.colour, bad: member.slots.flag === 2 })),
        ].sort((a, b) => a.at - b.at);
        row.forEach((item, i) => {
          const x = 380 + i * 24;
          surface.box(layer, { x: x - 3, y: GROUND - item.h * 4 - 3, w: 22, h: item.h * 4 + 3, radius: 10, colour: DARK });
          surface.box(layer, { x, y: GROUND - item.h * 4, w: 16, h: item.h * 4, radius: 8, colour: SNOW });
          surface.disc(layer, { x: x + 8, y: GROUND - item.h * 4 - 2, r: 7, colour: item.colour, alpha: item.bad ? 0.4 : 1 });
        });
        surface.trail(layer, { x: 370, y: GROUND }, { x: 672, y: GROUND }, { colour: SNOW, width: 3 });

        if (hold) return { say: "Count your snowman's bricks on the door" };
        if (!h) return { say: "Watch the row: this snowman is not yours" };
        const first = shared.dir ? "shortest" : "tallest";
        const flag = me.slots.flag;
        sign(surface, layer, { text: flag ? (flag === 1 ? "IN ORDER" : "TOO SOON") : `${first.toUpperCase()} FIRST`, colour: flag === 2 ? INK : GOLD, time });
        const early = (x) => (shared.dir ? x < h : x > h);
        const waiting = round.neighbours.some((n) => early(n.h) && rt < n.at) || cast.some((c) => c.slots.h > 0 && !c.slots.flag && early(c.slots.h));
        return { key: "act", say: flag ? "Wait for the next round" : `Press ${first} first: you have ${h} bricks`, now: !flag && !waiting };
      },
      unmount() {},
    };
  },
};
