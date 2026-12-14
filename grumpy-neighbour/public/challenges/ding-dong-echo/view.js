// Ding Dong Echo, browser half: the bell's notes as dots at their heights, lit one by one as they are sung back.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { cursor, gauge, lane, mark, sign } from "../../kit/widgets.js";
import { LEAD, stepsOf } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const MISS = "#ff8a5c";
const STAFF = { x: 250, w: 300, y: 300, h: 62 };
// What a held pad sends for a pitch, in quarter-tones: the stand-in for a microphone.
const PADS = [34, 42, 50, 58, 66];
const NONE = { pitch: 0, count: 0, dirs: 0, hits: 0, pct: 0 };

export default {
  id: "ding-dong-echo",
  name: "Ding Dong Echo",
  hint: () => "My doorbell has a tune. Sing it back.",
  how: "The bell plays a few notes, each higher or lower than the last. Sing them back from any note: only up and down count.",
  button: "SING",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    let pad = 0;
    const onKey = (event) => {
      const pitch = PADS["12345".indexOf(event.key)];
      if (!pitch || event.repeat) return;
      if (event.type === "keydown") pad = pitch; else if (pad === pitch) pad = 0;
    };
    if (performs) {
      io.sensors.open("level");
      const row = el("div", "ding-dong-echo-pads");
      PADS.forEach((pitch, i) => {
        const key = el("button", "ding-dong-echo-pad", String(i + 1));
        key.type = "button";
        key.style.setProperty("--rise", String(i));
        key.addEventListener("pointerdown", (event) => { event.preventDefault(); pad = pitch; });
        for (const name of ["pointerup", "pointerleave", "pointercancel"]) key.addEventListener(name, () => { if (pad === pitch) pad = 0; });
        row.append(key);
      });
      io.panel.append(row);
      window.addEventListener("keydown", onKey);
      window.addEventListener("keyup", onKey);
    }

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const phrase = io.spec.phrases[Math.min(shared.phrase, io.spec.phrases.length - 1)];
        const bell = stepsOf(phrase);
        const listening = hold || shared.mode === 0;
        const status = performs ? io.sensors.status("level") : "closed";
        const heard = status === "ready" ? io.sensors.read("level").pitch ?? 0 : 0;
        if (performs && !hold) io.signal("pitch", pad || heard);
        const pads = io.touch ? "hold a pad" : "hold a pad or a key 1 to 5";
        state.set(!performs ? ""
          : status === "ready" ? `Your microphone is on: sing or hum each note. Or ${pads}: 1 is low, 5 is high.`
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off: ${pads} for each note. 1 is low, 5 is high.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));
        const slots = (mine ?? cast[0])?.slots ?? NONE;

        lane(surface, layer, { label: listening ? "LISTEN" : "SING", colour: listening ? INK : GOLD });
        const rung = !listening ? phrase.notes.length : hold ? 0 : Math.max(0, Math.min(phrase.notes.length, Math.floor((shared.cursor - LEAD) / io.spec.gap) + 1));
        if (listening) phrase.notes.forEach((_, i) => mark(surface, layer, { at: (LEAD + i * io.spec.gap) / phrase.listen, state: i < rung ? "shown" : "wait", colour: WARM }));
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / Math.max(1, shared.span), colour: listening ? INK : GOLD });

        // The staff: one dot per bell note, left to right, a higher note higher up.
        const top = Math.max(1, ...phrase.notes);
        const points = phrase.notes.map((note, i) => ({ x: STAFF.x + (i / (phrase.notes.length - 1)) * STAFF.w, y: STAFF.y - (note / top) * STAFF.h }));
        points.forEach((point, i) => {
          if (i >= rung) { surface.disc(layer, { x: point.x, y: STAFF.y - STAFF.h / 2, r: 6, colour: INK, alpha: 0.35 }); return; }
          if (i > 0) surface.trail(layer, points[i - 1], point, { colour: INK, width: 3 });
        });
        points.forEach((point, i) => {
          if (i >= rung) return;
          const sung = !listening && slots.count > i;
          const right = i === 0 || ((slots.dirs >> (i - 1)) & 1 ? 1 : -1) === bell[i - 1];
          if (listening) surface.disc(layer, { x: point.x, y: point.y, r: 12, colour: WARM, glow: i === rung - 1 ? { colour: WARM, blur: 16 } : undefined });
          else if (sung) surface.disc(layer, { x: point.x, y: point.y, r: 13, colour: right ? GOLD : MISS, glow: right ? { colour: GOLD, blur: 14 } : undefined });
          else {
            surface.disc(layer, { x: point.x, y: point.y, r: 12, colour: "rgba(8, 12, 28, 0.85)" });
            surface.disc(layer, { x: point.x, y: point.y, r: 11 + (i === slots.count ? Math.sin(time * 10) * 2 : 0), colour: WARM, stroke: 4 });
          }
        });
        if (!listening) gauge(surface, layer, { value: slots.pitch ? Math.max(0.08, Math.min(1, (slots.pitch - 20) / 60)) : 0, line: 0, label: mine ? "your pitch" : "pitch" });

        const poses = {};
        for (const member of cast) {
          const pitch = member.slots.pitch;
          if (pitch) poses[member.seat] = { mouth: 0.9, armR: 0.6 + Math.min(1, pitch / 80) * 2, bob: 2 + Math.sin(time * 14) };
        }
        if (hold) return { say: "The bell plays first: watch its notes go up and down", poses };
        if (listening) {
          sign(surface, layer, { text: "LISTEN", colour: INK });
          return { say: "Listen: is each note higher or lower than the last?", poses };
        }
        const left = slots.count <= bell.length;
        const word = slots.count === 0 ? "SING!" : !left ? "DONE!" : bell[slots.count - 1] > 0 ? "HIGHER" : "LOWER";
        sign(surface, layer, { text: mine ? word : "THEIR TURN", colour: GOLD, loud: left && Boolean(mine), time });
        if (!mine) return { say: "They sing the bell's tune back", poses };
        if (!left) return { say: "That is the whole tune", poses };
        if (slots.count === 0) return { say: "Sing the first note, on any pitch, and hold it", now: true, poses };
        return { say: bell[slots.count - 1] > 0 ? "Now sing a higher note and hold it" : "Now sing a lower note and hold it", now: true, poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("keyup", onKey);
      },
    };
  },
};
