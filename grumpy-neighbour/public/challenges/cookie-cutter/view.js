// Cookie Cutter, browser half: the biscuit on the board, the cutters as buttons in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { DISPLAY, GOLD, INK, OUTLINE } from "../../art/theme.js";
import { cursor, lane, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const DOUGH = "#b8763c";
const ICING = "#fff4dc";
const MISS = "#ff8a5c";
const sizeOf = (cells) => [Math.max(...cells.map((cell) => cell[0])) + 1, Math.max(...cells.map((cell) => cell[1])) + 1];

function cutter(cells, number) {
  const [w, h] = sizeOf(cells);
  const button = el("button", "cookie-cutter-opt");
  button.type = "button";
  const grid = el("span", "cookie-cutter-grid");
  grid.style.gridTemplate = `repeat(${h}, var(--cc)) / repeat(${w}, var(--cc))`;
  for (const [x, y] of cells) {
    const cell = el("span", "cookie-cutter-cell");
    cell.style.gridArea = `${y + 1} / ${x + 1}`;
    grid.append(cell);
  }
  button.append(el("span", "cookie-cutter-num", String(number)), grid);
  return button;
}

function biscuit(surface, layer, cells, colour) {
  const [w, h] = sizeOf(cells);
  const size = Math.floor(Math.min(32, 156 / w, 80 / h));
  const left = 400 - (w * size) / 2;
  const top = 211 - (h * size) / 2;
  for (const [x, y] of cells) {
    surface.box(layer, { x: left + x * size, y: top + y * size, w: size, h: size, radius: 5, colour: DOUGH });
    surface.box(layer, { x: left + x * size, y: top + y * size, w: size, h: size, radius: 5, colour, stroke: 3 });
    surface.disc(layer, { x: left + (x + 0.5) * size, y: top + (y + 0.5) * size, r: size * 0.14, colour: ICING });
  }
}

export default {
  id: "cookie-cutter",
  name: "Cookie Cutter",
  hint: () => "Which cutter made this biscuit? They all look the same to me.",
  how: "A biscuit shows on the board. Tap the cutter that is the same shape, turned round.",
  button: "PICK",

  mount(io) {
    const rounds = io.spec.rounds;
    const row = el("div", "cookie-cutter-row");
    const tally = live("line tally");
    io.panel.replaceChildren(row, tally.node);
    const performs = io.role === "cast";
    let buttons = [];
    let index = -1;
    let open = false;
    let pick = 0;
    let drawn = "";
    const choose = (option) => { if (open && !pick && option < buttons.length) pick = index * 4 + option + 1; };
    const onKey = (event) => { if (!event.repeat && event.key >= "1" && event.key <= "4") choose(Number(event.key) - 1); };
    if (performs) document.addEventListener("keydown", onKey);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const round = hold ? 0 : Math.min(shared.round, rounds.length - 1);
        if (round !== index) {
          index = round;
          pick = 0;
          buttons = rounds[index].options.map((cells, i) => cutter(cells, i + 1));
          buttons.forEach((button, i) => { button.disabled = !performs; button.addEventListener("click", () => choose(i)); });
          row.replaceChildren(...buttons);
          drawn = "";
        }
        open = performs && !hold;
        if (open && pick) io.signal("pick", pick);
        const shown = mine ?? cast[0];
        const mark = hold ? 0 : shown?.slots.mark ?? 0;
        const choice = (!hold && shown?.slots.choice) || (mine && pick ? ((pick - 1) & 3) + 1 : 0);
        const key = `${choice}:${mark}`;
        if (key !== drawn) {
          drawn = key;
          buttons.forEach((button, i) => {
            const state = mark && i === rounds[index].answer ? "right" : i + 1 !== choice ? "" : mark === 2 ? "wrong" : "picked";
            button.dataset.state = state;
          });
        }
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${rounds.length}`));

        const at = hold ? 0 : shared.cursor / io.spec.span;
        lane(surface, layer, { label: `${index + 1} OF ${rounds.length}`, colour: mark ? INK : GOLD });
        if (at < 1) stretch(surface, layer, { from: at, to: 1, colour: GOLD, alpha: mark ? 0.35 : 0.85 });
        cursor(surface, layer, { at, colour: INK });
        const word = mark === 1 ? "THAT'S THE ONE!" : mark === 2 ? "WRONG CUTTER" : "WHICH CUTTER?";
        surface.text(layer, { x: 400, y: 150, value: word, size: 24, weight: 900, family: DISPLAY, align: "center", baseline: "middle", colour: mark === 2 ? MISS : mark ? GOLD : INK, outline: OUTLINE });
        biscuit(surface, layer, rounds[index].shape, mark === 1 ? GOLD : mark === 2 ? MISS : "#6b3f1c");

        // A performer scratches their head, then cheers or droops.
        const poses = {};
        for (const member of cast) {
          const got = hold ? 0 : member.slots.mark;
          poses[member.seat] = got === 1 ? { armL: 2.4, armR: 2.4, bob: Math.abs(Math.sin(time * 10)) * 8, mouth: 0.8 }
            : got === 2 ? { armL: 0.05, armR: 0.05, mouth: 0.15 }
              : { armL: 0.25, armR: 1.5 + Math.sin(time * 4 + member.seat) * 0.2 };
        }
        const turned = io.spec.level >= 2 ? "turned round, not flipped over" : "turned round";
        if (hold) return { say: `One cutter is this biscuit, ${turned}`, poses };
        if (!mine) return { say: "They look for the cutter that fits", poses };
        if (mark) return { say: mark === 1 ? "Right! That cutter fits" : "Not that one: see the gold cutter", poses };
        if (pick) return { say: "Picked…", poses };
        return { say: io.touch ? `Tap the same shape, ${turned}` : `Click the same shape, ${turned}, or press its number`, now: true, poses };
      },
      unmount() {
        document.removeEventListener("keydown", onKey);
        row.remove();
        tally.node.remove();
      },
    };
  },
};
