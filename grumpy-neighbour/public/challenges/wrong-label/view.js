// Wrong Label, browser half: the painted word is the big sign, the mittens to tap are in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { cursor, lamps, lane, mark, sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const NAMES = ["BLUE", "GOLD", "WHITE", "PINK"];
const PAINT = ["#4d8dff", GOLD, INK, "#ff6fb5"];
const MISS = "#ff8a5c";

export default {
  id: "wrong-label",
  name: "Wrong Label",
  hint: () => "Do not believe everything you read. Look at the paint.",
  how: "A colour word is painted in another colour. Tap the mitten in the colour of the paint, not the one the word says.",
  button: "TAP",

  mount(io) {
    const performs = io.role === "cast";
    const words = io.spec.words;
    const now = { index: 0, on: false };
    let answered = -1;
    let sent = 0;
    let chosen = 0;
    const tap = (colour) => {
      if (!performs || !now.on || answered === now.index) return;
      answered = now.index;
      chosen = colour + 1;
      sent = (now.index + 1) * 8 + chosen;
    };

    const row = el("div", "wrong-label-row");
    const mittens = io.spec.mittens.map((colour, place) => {
      const button = el("button", "wrong-label-mitten", io.touch || !performs ? "" : String(place + 1));
      button.type = "button";
      button.disabled = !performs;
      button.style.setProperty("--mitten", PAINT[colour]);
      button.setAttribute("aria-label", NAMES[colour]);
      button.addEventListener("pointerdown", (event) => { event.preventDefault(); tap(colour); });
      row.append(button);
      return { colour, button, state: "" };
    });
    const onKey = (event) => {
      const mitten = mittens[Number(event.key) - 1];
      if (mitten && !event.repeat) tap(mitten.colour);
    };
    if (performs) document.addEventListener("keydown", onKey);
    const tally = live("line tally");
    io.panel.replaceChildren(row, tally.node);
    const marks = words.map(() => 0);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const index = Math.min(shared.index, words.length);
        const word = words[Math.min(index, words.length - 1)];
        now.index = index;
        now.on = !hold && shared.on === 1 && index < words.length;
        if (performs && !hold) io.signal("pick", sent);

        // Whose answers the board shows: this player's when they perform, else the first performer's.
        const shown = mine ?? cast[0];
        const result = index < words.length ? shown?.slots.last ?? 0 : 0;
        const picked = (shown?.slots.pick ?? 0) || (performs && answered === index ? chosen : 0);
        if (result && index < words.length) marks[index] = result;
        mittens.forEach((mitten) => {
          const state = picked !== mitten.colour + 1 ? "" : result === 2 ? "wrong" : "picked";
          if (state !== mitten.state) { mitten.state = state; mitten.button.dataset.state = state; }
        });
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${words.length}`));

        lane(surface, layer, { label: "WORDS", colour: GOLD });
        words.forEach((_, i) => {
          const state = marks[i] === 1 ? "done" : marks[i] === 2 || i < index ? "past" : "todo";
          mark(surface, layer, { at: (i + 0.5) / words.length, state, colour: marks[i] === 2 ? MISS : GOLD });
        });
        cursor(surface, layer, { at: hold ? 0 : (index + (index < words.length ? shared.cursor / io.spec.step : 0)) / words.length, colour: INK });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.last === 1 });

        const poses = Object.fromEntries(cast.filter((member) => member.slots.pick > 0).map((member) => [member.seat, { armR: 2.6, mouth: member.slots.last === 1 ? 0.8 : 0 }]));
        if (hold) {
          sign(surface, layer, { text: "LOOK AT THE PAINT", colour: INK });
          return { say: "Tap the mitten in the colour of the paint", poses };
        }
        if (index >= words.length) {
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "That was the last word", poses };
        }
        if (!now.on) {
          if (shared.cursor === 0) sign(surface, layer, { text: "READY?", colour: INK });
          return { say: "Here comes a word: look at its paint", poses };
        }
        const due = Boolean(mine) && !picked;
        if (word.framed) surface.box(layer, { x: 255, y: 142, w: 290, h: 80, radius: 12, colour: INK, stroke: 5 });
        sign(surface, layer, { text: NAMES[word.word], colour: PAINT[word.paint], loud: due, time });
        if (result) surface.text(layer, { x: 400, y: 234, value: result === 1 ? "RIGHT" : "WRONG", size: 18, weight: 800, align: "center", baseline: "middle", colour: result === 1 ? PINE : MISS, outline: OUTLINE });
        if (!mine) return { say: "They tap the colour of the paint", poses };
        return { say: word.framed ? "In a frame: tap the colour the word says" : "Tap the mitten in the colour of the paint", now: due, poses };
      },
      unmount() { document.removeEventListener("keydown", onKey); },
    };
  },
};
