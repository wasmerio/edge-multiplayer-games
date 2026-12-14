// Up the Chimney, browser half: the lane shows whose turn it is, the chimney shows the note against the gold step to land in.
import { LOW, locate, rise } from "./rules.js";
import { live } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";
import { cursor, lane, mark, sign, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const FLUE = { x: 624, y: 142, w: 30, h: 130 };

// The chimney: the last note is the line, the gold band is where the next one must land, the dot is the note now.
function chimney(surface, layer, { high, dir, any, note }) {
  const y = (up) => (dir > 0 ? FLUE.y + FLUE.h - (up / 24) * FLUE.h : FLUE.y + (up / 24) * FLUE.h);
  const from = y(any ? 0 : LOW);
  const to = y(any ? 24 : high + 1);
  surface.box(layer, { ...FLUE, radius: 6, colour: "rgba(8, 12, 28, 0.72)" });
  surface.box(layer, { x: FLUE.x + 3, y: Math.min(from, to), w: FLUE.w - 6, h: Math.abs(from - to), radius: 4, colour: GOLD, alpha: 0.5 });
  surface.box(layer, { ...FLUE, radius: 6, colour: INK, stroke: 2, alpha: 0.8 });
  surface.text(layer, { x: FLUE.x - 8, y: (from + to) / 2, value: any ? "any note" : "sing here", size: 12, weight: 700, align: "right", baseline: "middle", colour: GOLD, outline: OUTLINE });
  if (!any) {
    surface.trail(layer, { x: FLUE.x - 6, y: y(0) }, { x: FLUE.x + FLUE.w + 6, y: y(0) }, { colour: INK, width: 3 });
    surface.text(layer, { x: FLUE.x - 8, y: y(0), value: "last note", size: 12, weight: 700, align: "right", baseline: "middle", colour: INK, outline: OUTLINE });
  }
  if (note < 0) return;
  const good = any || (note >= LOW && note <= high);
  surface.disc(layer, { x: FLUE.x + FLUE.w / 2, y: y(any ? 12 : note + 0.5), r: 9, colour: good ? GOLD : MISS, glow: { colour: good ? GOLD : MISS, blur: 12 } });
}

export default {
  id: "up-the-chimney",
  name: "Up the Chimney",
  hint: () => "Sing up my chimney, one at a time, each a step higher.",
  how: "Take turns to sing one note each. Every note must be a small step higher than the last one.",
  button: "SING",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    const { spec } = io;
    const part = (tick) => tick / spec.total;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const got = status === "ready" ? io.sensors.read("level") : {};
        const voice = status === "ready" && got.pitch !== undefined;
        if (voice && !hold) io.signal("pitch", got.pitch ?? 0);
        const stand = `${io.touch ? "the round button" : "Space"} stands in: hold it to slide your note, let go in the gold.`;
        state.set(!performs ? ""
          : voice ? "Your microphone is on. Nothing leaves this device but the note you sing."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : status === "ready" ? `Your microphone hears no notes yet, so ${stand}`
                : `Your microphone is off, so ${stand}`);
        tally.set(`Steps ${shared.steps}/${spec.turns.length - 1}`);

        const at = hold ? null : locate(spec, shared.cursor);
        const holder = at && cast.length ? cast[at.turn % cast.length] : null;
        const turn = at ? spec.turns[at.turn] : spec.turns[0];
        const any = !shared.last;
        lane(surface, layer, { label: "TURNS", colour: holder ? holder.colour : INK });
        spec.turns.forEach((_, t) => {
          const from = spec.lead + t * spec.len;
          const who = cast.length ? cast[t % cast.length] : null;
          stretch(surface, layer, { from: part(from), to: part(from + spec.len), colour: who?.colour ?? INK, alpha: at?.turn === t ? 0.9 : 0.35 });
          if (shared.seen & (1 << t)) mark(surface, layer, { at: part(from + spec.len / 2), state: shared.ok & (1 << t) ? "done" : "past", colour: shared.ok & (1 << t) ? GOLD : MISS });
        });
        cursor(surface, layer, { at: hold ? 0 : part(shared.cursor) });

        const heard = holder === mine && voice && got.pitch ? got.pitch : holder?.slots.pitch ?? 0;
        const up = heard ? (any ? 0 : rise(heard, shared.last, turn.dir)) : -1;
        chimney(surface, layer, { high: spec.high, dir: turn.dir, any, note: up });

        // Whoever sings opens their mouth; the turn-holder's arms go up with the note.
        const poses = {};
        for (const member of cast) {
          const sings = member.slots.pitch > 0;
          const lift = member === holder && up >= 0 ? 0.9 + Math.min(1, up / spec.high) * 1.6 : 0.25;
          poses[member.seat] = { mouth: sings ? 1 : 0, armL: lift, armR: lift, bob: sings ? Math.abs(Math.sin(time * 9 + member.seat)) * 4 : 0 };
        }

        const rule = "Take turns: each note a small step higher than the last";
        if (hold) return { say: rule, poses };
        if (!at) {
          const over = shared.cursor >= spec.lead;
          sign(surface, layer, { text: over ? "DONE!" : "READY…", colour: over ? GOLD : INK });
          return { say: over ? "That was the last note" : rule, poses };
        }
        const down = turn.dir < 0;
        const word = any ? "SING!" : down ? "LOWER!" : "HIGHER!";
        if (holder !== mine) {
          sign(surface, layer, { text: mine ? "LISTEN" : word, colour: holder?.colour ?? INK });
          return { say: `${holder?.name || "The next caroller"} sings ${any ? "the first note" : down ? "a step lower" : "a step higher"}`, poses };
        }
        sign(surface, layer, { text: word, colour: GOLD, loud: true, time });
        if (voice) return { say: any ? "Sing any note and hold it" : `Sing a little ${down ? "lower" : "higher"} than the last note`, now: true, poses };
        return { key: "act", say: any ? "Hold for a moment to sing the first note" : `Hold to slide the note ${down ? "down" : "up"}, let go in the gold`, now: true, poses };
      },
      unmount() {},
    };
  },
};
