// Secret Note, browser half: the note's signs on the board, your part of the key and the letter tiles in the panel.
import { el, live, sheet } from "../../kit/panel.js";
import { DISPLAY, GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { lane, stretch } from "../../kit/widgets.js";
import { encode } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const MISS = "#ff8a5c";
const SLOT = { w: 30, h: 48, gap: 4, word: 16, y: 140 };

export default {
  id: "secret-note",
  name: "Secret Note",
  hint: () => "His notes to the milkman are written in a code of his own.",
  how: "Each sign hides a letter. Read your part of the key, then type or tap the letter under the gold ring.",
  button: "ENTER",

  mount(io) {
    const { spec } = io;
    const performs = io.role === "cast";
    const keyLine = live("sn-key");
    const state = el("p", "sn-state");
    const tiles = spec.tiles.map((letter, tile) => {
      const button = el("button", "sn-tile", letter.toUpperCase());
      button.type = "button";
      button.addEventListener("click", () => enter(tile));
      return button;
    });
    io.panel.replaceChildren(keyLine.node, el("div", "sn-tiles", ""), state);
    io.panel.querySelector(".sn-tiles").append(...tiles);

    let next = -1;
    let locked = false;
    let move = 0;
    let flip = 0;
    let skip = { pos: -1, until: 0 };
    let clock = 0;
    let began = -1;

    function enter(tile) {
      if (!performs || next < 0 || locked) return;
      flip ^= 1;
      move = encode(next, tile, flip);
      skip = { pos: next, until: clock + 0.4 };
    }
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const tile = spec.tiles.indexOf(event.key.toLowerCase());
      if (tile >= 0) enter(tile);
    };
    if (performs) window.addEventListener("keydown", onKey);
    const seen = [];
    const cheer = [];
    let hidden = null;
    let shown = "";

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        clock = time;
        if (!hold && began < 0) began = time;
        const seat = mine ? cast.indexOf(mine) : -1;
        const pair = (pos) => spec.key[spec.note[pos]];
        const filled = (pos) => (shared.filled & (1 << pos)) !== 0;
        const count = spec.note.filter((_, pos) => filled(pos)).length;
        locked = (mine?.slots.lock ?? 0) > 0;
        next = -1;
        if (performs && !hold) {
          next = spec.note.findIndex((_, pos) => !filled(pos) && pair(pos).owner === seat && !(pos === skip.pos && time < skip.until));
        }
        if (performs && !hold) io.signal("move", move);

        const covered = performs && spec.hide > 0 && !hold && time - began > spec.hide / 30;
        if (covered !== hidden) {
          hidden = covered;
          io.panel.dataset.covered = covered ? "1" : "0";
        }
        const mineKey = spec.key.filter((each) => each.owner === seat).map((each) => `${each.sign} = ${each.letter.toUpperCase()}`).join("   ");
        const line = !performs ? "The carollers hold the key between them" : covered ? "The key is hidden: remember it" : seat >= 0 ? `Your key: ${mineKey || "nothing"}` : "";
        if (line !== shown) { shown = line; keyLine.set(line); }
        tiles.forEach((tile) => { tile.disabled = !performs || locked || next < 0; });
        state.textContent = locked ? "Wrong letter: tiles locked for a moment" : "";

        lane(surface, layer, { label: "NOTE", colour: GOLD });
        if (count > 0) stretch(surface, layer, { from: 0, to: count / spec.note.length, colour: GOLD });

        const gaps = spec.words.length - 1;
        const width = spec.note.length * (SLOT.w + SLOT.gap) - SLOT.gap + gaps * SLOT.word;
        let x = 426 - width / 2;
        let pos = 0;
        spec.words.forEach((length) => {
          for (let i = 0; i < length; i++, pos++) {
            const done = filled(pos);
            const mineNow = pos === next;
            surface.box(layer, { x, y: SLOT.y, w: SLOT.w, h: SLOT.h, radius: 8, colour: done ? GOLD : "rgba(8, 12, 28, 0.72)" });
            surface.box(layer, { x, y: SLOT.y, w: SLOT.w, h: SLOT.h, radius: 8, colour: mineNow ? GOLD : INK, stroke: mineNow ? 4 : 2, alpha: mineNow ? 1 : 0.5 });
            surface.text(layer, {
              x: x + SLOT.w / 2, y: SLOT.y + SLOT.h / 2, value: done ? pair(pos).letter.toUpperCase() : pair(pos).sign, size: done ? 26 : 22, weight: 900,
              family: DISPLAY, align: "center", baseline: "middle", colour: done ? "#1c1f33" : mineNow ? GOLD : INK, outline: done ? undefined : OUTLINE,
            });
            x += SLOT.w + SLOT.gap;
          }
          x += SLOT.word;
        });

        const poses = {};
        cast.forEach((member, i) => {
          const got = member.slots.got;
          seen[i] ??= got;
          if (got !== (seen[i] ?? got)) { seen[i] = got; cheer[i] = time + 0.6; }
          poses[i] = time < (cheer[i] ?? 0) ? { armR: -2.4, mouth: 1 } : member.slots.lock > 0 ? { armR: 0.3, mouth: 0.6 } : { armR: -0.9, mouth: 0.2 };
        });

        if (count >= spec.note.length) return { say: "The note is decoded", poses };
        if (hold) return { say: "Read the signs: the key is shared out", poses };
        if (!performs) return { say: "They decode the secret note", poses };
        if (next < 0) return { say: "Wait: your friends hold the next signs", now: false, poses };
        surface.text(layer, { x: 426, y: 232, value: pair(next).sign, size: 54, weight: 900, family: DISPLAY, align: "center", baseline: "middle", colour: locked ? MISS : PINE, outline: OUTLINE });
        return { say: `Enter the letter for ${pair(next).sign}`, now: !locked, poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
        io.panel.replaceChildren();
        delete io.panel.dataset.covered;
      },
    };
  },
};
