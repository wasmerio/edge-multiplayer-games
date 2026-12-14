// Sing the Vowels, browser half: the label's word on the board, vowels as golden bells, keys typed and bells sung.
import { live, tally as count } from "../../kit/panel.js";
import { DISPLAY, GOLD, INK, OUTLINE } from "../../art/theme.js";
import { cursor, gauge, lane, sign, stretch } from "../../kit/widgets.js";

const LINE = 100;
const HELD = 0.2;
const isVowel = (char) => "aeiou".includes(char);

export default {
  id: "sing-the-vowels",
  name: "Sing the Vowels",
  hint: () => "Half my labels have letters missing. Sing them back in, and type the rest.",
  how: "Type each letter, but at a golden bell sing a short LAA, then hush. Letters, LAA, letters.",
  button: "LAA",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    const target = io.spec.consonants;
    if (performs) {
      io.sensors.open("text", { target });
      io.sensors.open("level");
      if (io.touch) io.panel.append(io.sensors.element("text"));
    }
    let sung = 0;
    let held = 0;
    let armed = true;
    let wasHold = true;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const mic = performs && io.sensors.status("level") === "ready";
        if (performs && hold) io.sensors.open("text", { target });
        const typed = performs && io.sensors.status("text") === "ready" ? io.sensors.read("text").typed : 0;
        const raw = mic ? io.sensors.read("level").raw : 0;
        if (wasHold && !hold) { sung = 0; held = 0; armed = false; }
        wasHold = hold;
        if (raw >= LINE) held += dt; else { held = 0; armed = true; }
        if (armed && held >= HELD && !hold) { sung = Math.min(255, sung + 1); armed = false; }
        if (performs && !hold) { io.signal("typed", typed); io.signal("sung", sung); io.signal("loud", raw); }
        state.set(!performs ? "" : mic ? "Your microphone is on. Nothing leaves this device but how loud you are."
          : io.sensors.status("level") === "opening" ? "Allow the microphone when the browser asks…"
            : `Your microphone is off, so ${io.touch ? "the round button" : "Space"} stands in for each LAA.`);

        const shown = mine ?? cast[0];
        const pos = shown?.slots.pos ?? 0;
        tally.set(count(cast, mine, (member) => `${member.slots.pos}/${io.spec.total}`));
        const letters = io.spec.letters;
        let start = 0;
        let word = io.spec.words[0];
        for (const each of io.spec.words) { word = each; if (pos < start + each.length) break; start += each.length; }
        const mark = pos - start;
        const done = pos >= io.spec.total;

        lane(surface, layer, { label: "LABEL", colour: GOLD });
        if (pos > 0) stretch(surface, layer, { from: 0, to: pos / io.spec.total, colour: GOLD });
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / io.spec.clock });
        gauge(surface, layer, { value: (shown?.slots.loud ?? 0) / 255, line: LINE / 255, label: "voice" });

        const step = Math.min(56, 400 / word.length);
        const left = 330 - ((word.length - 1) * step) / 2;
        [...word].forEach((char, i) => {
          const x = left + i * step;
          const state_ = done || i < mark ? "done" : i === mark ? "now" : "todo";
          if (isVowel(char)) {
            surface.disc(layer, { x, y: 350, r: 27, colour: GOLD, alpha: state_ === "todo" ? 0.45 : 1, glow: state_ === "now" ? { colour: GOLD, blur: 18 } : undefined });
            surface.disc(layer, { x, y: 380, r: 6, colour: GOLD, alpha: state_ === "todo" ? 0.45 : 1 });
          }
          surface.text(layer, {
            x, y: 350, value: char.toUpperCase(), size: state_ === "now" ? 44 : 36, weight: 900, family: DISPLAY, align: "center", baseline: "middle",
            colour: isVowel(char) ? "#2a1a00" : state_ === "done" ? GOLD : INK, alpha: state_ === "todo" ? 0.55 : 1, outline: isVowel(char) ? undefined : OUTLINE,
          });
        });

        const poses = {};
        for (const member of cast) poses[member.seat] = { mouth: Math.min(1, member.slots.loud / 200) };
        if (hold) return { say: "Type the letters, sing a LAA at each golden bell", poses };
        if (done) { sign(surface, layer, { text: "DONE!", colour: GOLD }); return { say: "The label is complete", poses }; }
        const char = letters[pos];
        const vowel = isVowel(char);
        if (!mine) { sign(surface, layer, { text: vowel ? "LAA!" : char.toUpperCase(), colour: vowel ? GOLD : INK }); return { say: "They type and sing the label", poses }; }
        sign(surface, layer, { text: vowel ? "LAA!" : char.toUpperCase(), colour: GOLD, loud: vowel, time });
        if (!vowel) return { say: `Type the letter ${char.toUpperCase()}`, poses };
        return mic ? { say: "Sing a short LAA, then hush", now: true, poses } : { key: "act", say: "Press the button for the LAA", now: true, poses };
      },
      unmount() {},
    };
  },
};
