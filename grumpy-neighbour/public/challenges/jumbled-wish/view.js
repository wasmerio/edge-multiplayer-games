// Jumbled Wish, browser half: the jumbled tiles on the board, the answer filling in under them as it is typed.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const BACK = "rgba(8, 12, 28, 0.72)";

// One row of letters, centred on the board. look(i) gives a letter its colour, its alpha and whether it sits on a tile.
function row(surface, layer, letters, y, look) {
  const step = Math.min(46, 440 / letters.length);
  const from = 400 - ((letters.length - 1) * step) / 2;
  letters.forEach((letter, i) => {
    const { colour = INK, alpha = 1, tile = false } = look(i);
    const x = from + i * step;
    if (tile) {
      surface.box(layer, { x: x - step / 2 + 3, y: y - 22, w: step - 6, h: 44, radius: 8, colour: BACK, alpha });
      surface.box(layer, { x: x - step / 2 + 3, y: y - 22, w: step - 6, h: 44, radius: 8, colour, stroke: 2, alpha: alpha * 0.8 });
    }
    surface.text(layer, { x, y, value: letter.toUpperCase(), size: Math.min(30, step * 0.72), weight: 900, align: "center", baseline: "middle", colour, outline: OUTLINE, alpha });
  });
}

export default {
  id: "jumbled-wish",
  name: "Jumbled Wish",
  hint: () => "My list got jumbled in the sack. What did I ask for?",
  how: "A winter word comes up jumbled. Work it out and type it. A wrong key costs a letter.",
  button: "TYPE",

  mount(io) {
    const { words, slot, total } = io.spec;
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const performs = io.role === "cast";
    if (performs && io.touch) io.panel.append(io.sensors.element("text"));
    let opened = -1;
    let base = 0;
    let seen = 0;
    let shownWrong = 0;
    let flash = 0;

    return {
      frame({ shared, cast, mine, surface, layer, dt, hold }) {
        const at = Math.min(shared.word ?? 0, words.length - 1);
        const { word, jumble } = words[at];
        const who = mine ?? cast[0];
        const stage = hold ? 0 : shared.stage ?? 0;
        // Each word is a new text for the keyboard; the wrong keys are counted across all of them.
        if (performs && !hold && at !== opened) { base += seen; seen = 0; opened = at; io.sensors.open("text", { target: word }); }
        const got = performs && !hold && io.sensors.status("text") === "ready" ? io.sensors.read("text") : null;
        const local = got && got.typed !== undefined ? got : null;
        if (local) {
          seen = local.wrong;
          io.signal("word", at + 1);
          io.signal("typed", local.typed);
          io.signal("wrong", (base + seen) & 255);
        }
        const typed = hold ? 0 : Math.min(word.length, Math.max(local?.typed ?? 0, who?.slots.typed ?? 0));
        const given = hold ? 0 : shared.given ?? 0;
        const wrong = local ? base + seen : who?.slots.lost ?? 0;
        if (wrong > shownWrong) flash = 0.25;
        shownWrong = wrong;
        flash = Math.max(0, flash - dt);
        tally.set(`Word ${at + 1} of ${words.length} · ${count(cast, mine, (member) => `${member.slots.earned ?? 0}/${total} letters`)}`);

        const part = hold ? 1 : (shared.left ?? 0) / slot;
        lane(surface, layer, { label: "TIME", colour: part < 0.25 ? MISS : GOLD });
        if (part > 0.02) stretch(surface, layer, { from: 0, to: part, colour: part < 0.25 ? MISS : GOLD });

        const poses = {};
        for (const member of cast) {
          const beat = (member.slots.typed ?? 0) % 2;
          poses[member.seat] = { armL: 0.8 + beat * 0.7, armR: 1.5 - beat * 0.7 };
        }
        if (stage === 3) {
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "That was the last word", poses };
        }

        // A tile goes dim once its letter is typed.
        const used = [...jumble].map(() => false);
        for (const letter of word.slice(0, typed)) {
          const i = [...jumble].findIndex((each, k) => each === letter && !used[k]);
          if (i >= 0) used[i] = true;
        }
        row(surface, layer, hold ? [...jumble].map(() => "?") : [...jumble], 162, (i) => ({ tile: true, colour: flash > 0 ? MISS : INK, alpha: used[i] || stage ? 0.35 : 1 }));
        const answer = [...word].map((letter, i) => (stage || i < typed || i < given ? letter : "·"));
        row(surface, layer, answer, 218, (i) => (stage === 2 ? { tile: true, colour: MISS } : stage === 1 || i < typed ? { tile: true, colour: GOLD } : { tile: true, colour: INK, alpha: i < given ? 0.9 : 0.55 }));

        if (hold) return { say: "A jumbled word comes up: type it the right way round", poses };
        if (stage === 1) return { say: `${word.toUpperCase()}! Got it`, poses };
        if (stage === 2) return { say: `Time is up: it was ${word.toUpperCase()}`, poses };
        if (!performs) return { say: "Shout the word to help them!", poses };
        if (given > typed) return { say: `Stuck? The next letter is ${word[typed].toUpperCase()}`, now: true, poses };
        return { say: jumble.length > word.length ? "Type the word: one letter does not belong" : "Unjumble the word and type it", now: true, poses };
      },
      unmount() {},
    };
  },
};
