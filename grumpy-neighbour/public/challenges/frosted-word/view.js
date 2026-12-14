// Frosted Word, browser half: the panes on the board, the letter tiles in the panel, one pick per turn.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const FROST = "#bfe3f5";
const CRACK = "#ff8a5c";
const letterOf = (code) => String.fromCharCode(96 + code);

export default {
  id: "frosted-word",
  name: "Frosted Word",
  hint: () => "Guess the word on my window. One letter each, in turn.",
  how: "Pick a letter when it is your turn. Right letters clear the glass, wrong ones crack it.",
  button: "PICK",

  mount(io) {
    const performs = io.role === "cast";
    const tally = live("line tally");
    const note = live("line fw-note");
    const grid = el("div", "fw-tiles");
    const tiles = new Map(io.spec.tiles.map((code) => {
      const tile = el("button", "fw-tile", letterOf(code).toUpperCase());
      tile.type = "button";
      tile.addEventListener("click", () => choose(code));
      grid.append(tile);
      return [code, tile];
    }));
    io.panel.replaceChildren(tally.node, note.node, grid);

    let word = 0;
    let tried = 0;
    let mineNow = false;
    let pick = 0;
    let shown = "";
    function choose(code) {
      if (!performs || !mineNow || tried & (1 << code)) return;
      pick = code;
    }
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !/^[a-z]$/i.test(event.key)) return;
      if (tiles.has(event.key.toLowerCase().charCodeAt(0) - 96)) choose(event.key.toLowerCase().charCodeAt(0) - 96);
    };
    window.addEventListener("keydown", onKey);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const spec = io.spec;
        const index = Math.min(shared.word, spec.words.length - 1);
        const text = spec.words[index].text;
        const phase = hold ? 0 : shared.status & 3;
        const cracks = shared.status >> 2;
        const bits = (shared.triedLo << 1) | (shared.triedHi << 14);
        const holder = cast.length ? cast[shared.turn % cast.length] : null;
        const mineTurn = !hold && phase === 0 && Boolean(mine) && holder === mine;
        if (index !== word || bits !== tried) { word = index; tried = bits; pick = 0; }
        if (mineTurn !== mineNow) { mineNow = mineTurn; pick = 0; }
        if (performs && !hold && mineNow && pick) { io.signal("letter", pick); io.signal("word", index + 1); }

        const key = `${index}:${bits}:${mineNow}:${pick}`;
        if (key !== shown) {
          shown = key;
          for (const [code, tile] of tiles) {
            tile.disabled = !mineNow || Boolean(bits & (1 << code));
            tile.dataset.state = bits & (1 << code) ? "tried" : pick === code ? "pick" : "open";
          }
        }
        tally.set(count(cast, mine, (member) => `${member.slots.right} right, ${member.slots.wrong} cracked`));
        note.set(!performs ? "" : mineNow ? "Your turn: tap a letter" + (io.touch ? "" : " or press its key") : holder ? `${holder.name} picks next` : "");

        lane(surface, layer, { label: "TURN", colour: mineNow ? GOLD : INK });
        if (phase === 0 && !hold && shared.left > 0) stretch(surface, layer, { from: 0, to: shared.left / spec.turn, colour: mineNow ? GOLD : INK, alpha: 0.85 });

        const count_ = text.length;
        const w = Math.min(56, 430 / count_);
        const x0 = 400 - (count_ * w) / 2;
        [...text].forEach((char, i) => {
          const clear = phase !== 0 || (shared.panes & (1 << i)) !== 0;
          const x = x0 + i * w + 2;
          surface.box(layer, { x, y: 335, w: w - 4, h: 70, radius: 8, colour: clear ? "rgba(8, 12, 28, 0.72)" : FROST, alpha: clear ? 1 : 0.8 });
          surface.box(layer, { x, y: 335, w: w - 4, h: 70, radius: 8, colour: clear && phase === 2 ? CRACK : INK, stroke: 3, alpha: 0.8 });
          if (clear) surface.text(layer, { x: x + (w - 4) / 2, y: 370, value: char.toUpperCase(), size: Math.min(40, w * 0.7), weight: 900, align: "center", baseline: "middle", colour: phase === 2 ? CRACK : GOLD });
        });
        for (let k = 0; k < Math.min(cracks, 6); k++) {
          const x = x0 + ((k * 37) % Math.max(1, count_ * w - 30)) + 10;
          surface.trail(layer, { x, y: 331 }, { x: x + 18, y: 371 }, { colour: CRACK, width: 3 });
          surface.trail(layer, { x: x + 18, y: 371 }, { x: x + 4, y: 411 }, { colour: CRACK, width: 3 });
        }

        const poses = {};
        if (holder && phase === 0 && !hold) poses[holder.seat] = { armL: 0.4, armR: -2.4, bob: Math.sin(time * 8) * 0.2, mouth: 0.4 };
        if (hold) return { say: "A word is hidden behind the frost: guess it one letter at a time", poses };
        if (phase === 1) { sign(surface, layer, { text: "CLEAR!", colour: GOLD }); return { say: "The window is clear", poses }; }
        if (phase === 2) { sign(surface, layer, { text: "FROZEN", colour: CRACK }); return { say: "The word stays hidden", poses }; }
        if (mineNow) {
          sign(surface, layer, { text: "PICK!", colour: GOLD, loud: true, time });
          return { say: pick ? `Picked ${letterOf(pick).toUpperCase()}` : "Pick a letter for the window", now: !pick, poses };
        }
        sign(surface, layer, { text: "WAIT", colour: INK });
        return { say: holder ? `${holder.name} picks a letter` : "Wait for your turn", poses };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
