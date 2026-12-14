// One Note, browser half: a note line with one dot per voice and the gold band they have to share.
import { LOUD_AT, OCTAVE, partAt } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, WARM } from "../../art/theme.js";
import { cursor, gauge, lamps, lane, sign, stretch } from "../../kit/widgets.js";

const LINE = { x: 240, y: 232, w: 320, h: 26 };
const BACK = "rgba(8, 12, 28, 0.72)";
const xOf = (note) => LINE.x + ((note + 0.5) / OCTAVE) * LINE.w;

// A gold stretch of the note line, `span` notes wide from `from`; it wraps round the octave.
function band(surface, layer, from, span, alpha) {
  const start = ((from % OCTAVE) + OCTAVE) % OCTAVE;
  const first = Math.min(span, OCTAVE - start);
  const cell = LINE.w / OCTAVE;
  surface.box(layer, { x: LINE.x + start * cell, y: LINE.y + 3, w: first * cell, h: LINE.h - 6, radius: 6, colour: GOLD, alpha });
  if (span > first) surface.box(layer, { x: LINE.x, y: LINE.y + 3, w: (span - first) * cell, h: LINE.h - 6, radius: 6, colour: GOLD, alpha });
}

export default {
  id: "one-note",
  name: "One Note",
  hint: () => "Call that a choir? Find one note. The same one, all of you.",
  how: "Hum one long note and slide it until your dot sits in the gold band (with friends, all dots together). Then hold it there.",
  button: "HUM",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    const { spec } = io;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        if (ready && !hold) {
          const got = io.sensors.read("level");
          io.signal("pitch", got.pitch ?? 0);
          // At least 1, so the host knows this device listens and does not take the button for it.
          io.signal("loud", Math.max(1, got.level ?? 0));
        }
        const stand = io.touch ? "the round button" : "Space";
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but your note and how loud it is."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, so ${stand} stands in for it: hold it to hum.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const at = hold ? { part: spec.parts[0], into: 0 } : partAt(spec, shared.cursor) ?? { part: { kind: "rest", note: 0 }, into: 0 };
        const kind = at.part.kind;
        const shown = mine ?? cast[0];
        const inside = Boolean(shown?.slots.in);
        const holding = kind === "hold";

        lane(surface, layer, { label: holding ? "HOLD" : kind === "rest" ? "REST" : "FIND", colour: holding ? GOLD : INK });
        for (const part of spec.parts) {
          if (part.kind === "hold") stretch(surface, layer, { from: part.from / spec.total, to: (part.from + part.len) / spec.total, colour: GOLD, alpha: 0.85 });
        }
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / spec.total });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.in === 1 });
        if (shown) gauge(surface, layer, { value: shown.slots.loud / 255, line: LOUD_AT / 255, label: mine ? "you" : "" });

        // The note line: low at the left, high at the right, one octave wide.
        surface.box(layer, { x: LINE.x, y: LINE.y, w: LINE.w, h: LINE.h, radius: 10, colour: BACK });
        surface.box(layer, { x: LINE.x, y: LINE.y, w: LINE.w, h: LINE.h, radius: 10, colour: INK, stroke: 2, alpha: 0.7 });
        surface.text(layer, { x: LINE.x - 8, y: LINE.y + LINE.h / 2, value: "low", size: 13, weight: 700, align: "right", baseline: "middle", colour: INK, outline: OUTLINE });
        surface.text(layer, { x: LINE.x + LINE.w + 8, y: LINE.y + LINE.h / 2, value: "high", size: 13, weight: 700, align: "left", baseline: "middle", colour: INK, outline: OUTLINE });
        // At level 3 the line goes dark once the voices have met: hold it by ear.
        const dark = spec.blind && holding && !hold && shared.met >= (spec.solo ? 1 : 2);
        if (dark) {
          surface.text(layer, { x: LINE.x + LINE.w / 2, y: LINE.y + LINE.h / 2, value: "by ear now", size: 14, weight: 800, align: "center", baseline: "middle", colour: GOLD, outline: OUTLINE });
        } else if (kind !== "rest") {
          if (spec.solo) {
            band(surface, layer, at.part.note - spec.band, spec.band * 2 + 1, 0.4);
            surface.disc(layer, { x: xOf(at.part.note), y: LINE.y - 12, r: 8, colour: WARM, glow: { colour: WARM, blur: 14 } });
          } else if (!hold && shared.anchor > 0) {
            band(surface, layer, shared.anchor - 1, spec.band + 1, 0.4);
          }
          if (!hold) for (const member of cast) {
            if (!member.slots.note) continue;
            const x = xOf(member.slots.note - 1);
            const own = member === mine;
            if (own) surface.disc(layer, { x, y: LINE.y + LINE.h / 2, r: 12, colour: INK });
            surface.disc(layer, { x, y: LINE.y + LINE.h / 2, r: own ? 9 : 7, colour: member.colour, glow: member.slots.in ? { colour: member.colour, blur: 12 } : undefined });
          }
        }

        // A humming caroller opens their mouth; one who is on the note raises an arm.
        const poses = {};
        for (const member of cast) {
          poses[member.seat] = { mouth: member.slots.note ? 0.75 : 0, armR: member.slots.in ? 2.4 : 0.9, bob: member.slots.note ? Math.sin(time * 6 + member.seat) * 2 : 0 };
        }
        const goal = spec.solo ? "onto the lamp" : "until all the dots sit together";
        if (hold) return { say: `Hum one long note and slide it ${goal}`, poses };
        if (kind === "rest") {
          sign(surface, layer, { text: "BREATHE", colour: INK });
          return { say: "Breathe: one more note is coming", poses };
        }
        sign(surface, layer, { text: holding ? (inside || !mine ? "HOLD IT!" : "SLIDE!") : "HUM", colour: holding ? GOLD : INK, loud: holding && inside && Boolean(mine), time });
        if (!mine) return { say: holding ? "They hold one note together" : "They look for one note", poses };
        if (!ready) return { key: "act", say: holding ? "Hold the button to hold the note" : "Hold the button to hum", now: holding, poses };
        if (!shown.slots.note) return { say: "Hum louder: your dot is not on the line", now: holding, poses };
        if (inside) return { say: holding ? "Hold that note!" : "That is the note: keep it", now: holding, poses };
        if (spec.solo) {
          const up = (at.part.note - (shown.slots.note - 1) + OCTAVE) % OCTAVE < OCTAVE / 2;
          return { say: up ? "Slide your voice up to the lamp" : "Slide your voice down to the lamp", now: holding, poses };
        }
        return { say: shared.anchor > 0 ? "Slide your dot into the gold band" : "Slide your voice onto somebody's note", now: holding, poses };
      },
      unmount() {},
    };
  },
};
