// Lost Note, browser half: hum, slide away, hum again; a pitch meter beside the lane shows the voice.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";
import { cursor, lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const VOICES = [
  { word: "LOW", pitch: 30, code: "Digit1" },
  { word: "MID", pitch: 44, code: "Digit2" },
  { word: "HIGH", pitch: 58, code: "Digit3" },
];

const MISS = "#ff8a5c";
const TOP = 80;
const BAR = { x: 632, y: 150, w: 26, h: 120 };
const at = (pitch) => BAR.y + BAR.h - 3 - Math.min(1, pitch / TOP) * (BAR.h - 6);

function meter(surface, layer, { pitch, band, ghost, label }) {
  surface.box(layer, { x: BAR.x, y: BAR.y, w: BAR.w, h: BAR.h, radius: 8, colour: "rgba(8, 12, 28, 0.72)" });
  if (band) surface.box(layer, { x: BAR.x + 2, y: at(band + 4), w: BAR.w - 4, h: at(band - 4) - at(band + 4), radius: 4, colour: MISS, alpha: 0.55 });
  if (ghost) surface.trail(layer, { x: BAR.x - 8, y: at(ghost) }, { x: BAR.x + BAR.w + 8, y: at(ghost) }, { colour: GOLD, width: 3 });
  if (pitch) surface.disc(layer, { x: BAR.x + BAR.w / 2, y: at(pitch), r: 8, colour: INK, glow: { colour: INK, blur: 10 } });
  surface.box(layer, { x: BAR.x, y: BAR.y, w: BAR.w, h: BAR.h, radius: 8, colour: INK, stroke: 2, alpha: 0.8 });
  surface.text(layer, { x: BAR.x + BAR.w / 2, y: BAR.y + BAR.h + 8, value: label, size: 12, weight: 700, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
}

export default {
  id: "lost-note",
  name: "Lost Note",
  hint: () => "I had a note here a moment ago. Now where did I put it?",
  how: "Hum one note when the sign says HUM. When it says SLIDE, slide your voice far away. When it says AGAIN, hum your first note.",
  button: "HUM",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    const pad = el("div", "lost-note-pad");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    const phases = io.spec.phases;

    let held = 0;
    const keys = {};
    const press = (button, pitch, on) => {
      keys[pitch] = on;
      held = Object.keys(keys).reverse().map(Number).find((p) => keys[p]) ?? 0;
      if (on) button.dataset.down = "";
      else delete button.dataset.down;
    };
    const buttons = VOICES.map(({ word, pitch, code }) => {
      const button = el("button", "", `${word} ${code.slice(-1)}`);
      button.type = "button";
      button.addEventListener("pointerdown", (event) => { event.preventDefault(); press(button, pitch, true); });
      for (const type of ["pointerup", "pointercancel", "pointerleave"]) button.addEventListener(type, () => press(button, pitch, false));
      pad.append(button);
      return { button, pitch, code };
    });
    const onKey = (on) => (event) => {
      const found = buttons.find((entry) => entry.code === event.code);
      if (found && !event.repeat) press(found.button, found.pitch, on);
    };
    const keyDown = onKey(true);
    const keyUp = onKey(false);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    let padded = false;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const deaf = performs && (status === "denied" || status === "missing");
        if (deaf !== padded) { padded = deaf; if (deaf) io.panel.append(pad); else pad.remove(); }
        const got = status === "ready" ? io.sensors.read("level") : {};
        const voice = deaf ? held : got.pitch ?? 0;
        if ((status === "ready" || deaf) && !hold) io.signal("pitch", voice);
        state.set(!performs ? ""
          : status === "ready" ? "Your microphone is on. Nothing leaves this device but the height of your hum."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `No microphone, so hold a key to hum: ${io.touch ? "tap and hold LOW, MID or HIGH" : "LOW 1, MID 2 or HIGH 3"}. Hum the same one again to match.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const shown = mine ?? cast[0];
        const now = hold ? phases[0] : phases[phases.findIndex((p) => shared.cursor < p.from + p.len)] ?? phases[phases.length - 1];
        const lit = now.kind !== 1;
        lane(surface, layer, { label: lit ? "HUM" : "SLIDE", colour: lit ? GOLD : INK });
        for (const phase of phases) stretch(surface, layer, { from: phase.from / io.spec.total, to: (phase.from + phase.len) / io.spec.total, colour: phase.kind === 1 ? INK : GOLD, alpha: phase.kind === 1 ? 0.3 : 0.85 });
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / io.spec.total, colour: lit ? GOLD : INK });

        const pitch = shown?.slots.pitch ?? 0;
        const first = now.kind === 0;
        if (first || now.kind === 1) meter(surface, layer, { pitch, band: first ? shown?.slots.band : 0, label: mine ? "you" : "" });
        else if (io.spec.level === 0) meter(surface, layer, { pitch, ghost: shown?.slots.note, label: "your note" });

        const poses = {};
        for (const member of cast) poses[member.seat] = { mouth: member.slots.pitch ? 0.7 : 0.1, bob: Math.sin(time * 6) * (member.slots.pitch ? 0.4 : 0) };

        if (hold) return { say: "Hum a note when the lamp is lit", poses };
        if (!mine) return { say: lit ? "They hum a note" : "They slide away", poses };
        if (first) {
          sign(surface, layer, { text: "HUM", colour: GOLD, loud: true, time });
          return { say: shown.slots.band ? (deaf ? "Hold a key that is not in the red band" : "Hum a note outside the red band, and hold it") : deaf ? "Hold one key, and remember it" : "Hum one steady note, and remember it", poses };
        }
        if (now.kind === 1) {
          sign(surface, layer, { text: "SLIDE", colour: INK });
          return { say: deaf ? "Hold a different key, far from your first" : "Slide your voice far away from your note", poses };
        }
        sign(surface, layer, { text: "AGAIN", colour: GOLD, loud: true, time });
        return { say: deaf ? "Hold your first key again" : "Hum your first note again", poses };
      },
      unmount() {
        window.removeEventListener("keydown", keyDown);
        window.removeEventListener("keyup", keyUp);
        pad.remove();
      },
    };
  },
};
