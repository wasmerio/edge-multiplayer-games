// Catch the Cat, browser half: six windows on the board and in the panel; a tap is sent as its window and a counter.
import { CAT, PANES } from "./rules.js";
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { DARK, GOLD, INK, OUTLINE } from "../../art/theme.js";
import { cursor, lane, mark } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const MISS = "#ff8a5c";
const FUR = { cat: "#f4a261", dog: "#a9785a" };
const BACK = "rgba(8, 12, 28, 0.72)";
const GRID = { x: 262, y: 140, w: 84, h: 50, gap: 12 };
const WORDS = { "": "", cat: "CAT", dog: "DOG", got: "GOT!", woof: "WOOF!" };

function face(surface, layer, x, y, dog) {
  const fur = dog ? FUR.dog : FUR.cat;
  for (const side of [-1, 1]) {
    if (dog) surface.box(layer, { x: x + side * 13 - 4, y: y - 8, w: 8, h: 17, radius: 4, colour: "#6f4a36" });
    else surface.trail(layer, { x: x + side * 8, y: y - 6 }, { x: x + side * 11, y: y - 16 }, { colour: fur, width: 7 });
  }
  surface.disc(layer, { x, y, r: 12, colour: fur });
  for (const side of [-1, 1]) {
    surface.disc(layer, { x: x + side * 4.5, y: y - 2, r: 2, colour: DARK });
    if (!dog) surface.trail(layer, { x: x + side * 5, y: y + 4 }, { x: x + side * 17, y: y + 2 }, { colour: INK, width: 1.5 });
  }
  surface.disc(layer, { x, y: y + 4, r: dog ? 3.5 : 2, colour: dog ? DARK : "#ff8fab" });
}

function pane(surface, layer, n, state) {
  const x = GRID.x + ((n - 1) % 3) * (GRID.w + GRID.gap);
  const y = GRID.y + Math.floor((n - 1) / 3) * (GRID.h + GRID.gap);
  const dog = state === "dog" || state === "woof";
  const colour = !state ? INK : dog ? MISS : GOLD;
  surface.box(layer, { x, y, w: GRID.w, h: GRID.h, radius: 8, colour: BACK });
  if (state === "got") surface.box(layer, { x, y, w: GRID.w, h: GRID.h, radius: 8, colour: GOLD, alpha: 0.25 });
  surface.box(layer, { x, y, w: GRID.w, h: GRID.h, radius: 8, colour, stroke: state ? 3 : 2, alpha: state ? 1 : 0.5 });
  surface.text(layer, { x: x + 7, y: y + 6, value: String(n), size: 12, weight: 800, align: "left", baseline: "top", colour: INK, alpha: 0.7 });
  if (!state) return;
  face(surface, layer, x + GRID.w / 2, y + 21, dog);
  surface.text(layer, { x: x + GRID.w / 2, y: y + GRID.h - 3, value: WORDS[state], size: 12, weight: 900, align: "center", baseline: "bottom", colour, outline: OUTLINE });
}

const bitsOf = (member) => (member?.slots.lo ?? 0) | ((member?.slots.hi ?? 0) << 8);

export default {
  id: "catch-the-cat",
  name: "Catch the Cat",
  hint: () => "Mittens got out again. Catch her, and mind the dog.",
  how: "The cat pops up in one of six windows: tap that window before she ducks. Never tap the dog.",
  button: "TAP",

  mount(io) {
    const performs = io.role === "cast";
    let taps = 0;
    let tapped = 0;
    const tap = (n) => { if (performs) { tapped = n; taps = (taps + 1) & 255; } };
    const grid = el("div", "catch-the-cat-grid");
    if (!performs) grid.dataset.watch = "1";
    const buttons = Array.from({ length: PANES }, (_, i) => {
      const node = el("button", "catch-the-cat-pane", String(i + 1));
      node.type = "button";
      node.addEventListener("pointerdown", (event) => { event.preventDefault(); tap(i + 1); });
      grid.append(node);
      return node;
    });
    const tally = live("line tally");
    io.panel.replaceChildren(grid, tally.node);
    const onKey = (event) => { const n = Number(event.key); if (!event.repeat && n >= 1 && n <= PANES) tap(n); };
    if (performs) document.addEventListener("keydown", onKey);
    const drawn = buttons.map(() => null);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        if (performs && !hold) { io.signal("pane", tapped); io.signal("taps", taps); }
        const tick = hold ? 0 : shared.tick;
        const bits = bitsOf(mine ?? cast[0]);
        tally.set(count(cast, mine, (member) => `${member.slots.hits}/${io.spec.cats} cats${member.slots.cost ? `, ${member.slots.cost} wrong` : ""}`));

        lane(surface, layer, { label: "CATS", colour: GOLD });
        const states = Array(PANES + 1).fill("");
        const reach = new Set();
        let due = false;
        let dog = false;
        io.spec.shows.forEach((show, i) => {
          if (hold || tick < show.at) return;
          const on = tick < show.at + show.len;
          const got = ((bits >> i) & 1) === 1;
          if (show.kind === CAT) mark(surface, layer, { at: show.at / io.spec.total, state: got ? "done" : on ? "todo" : "past", time });
          if (!on) return;
          states[show.pane] = show.kind === CAT ? (got ? "got" : "cat") : got ? "woof" : "dog";
          if (show.kind === CAT && !got) due = true;
          if (show.kind !== CAT) dog = true;
          if (show.kind === CAT) for (const member of cast) if (!((bitsOf(member) >> i) & 1)) reach.add(member.seat);
        });
        cursor(surface, layer, { at: tick / io.spec.total, colour: GOLD });
        for (let n = 1; n <= PANES; n++) {
          pane(surface, layer, n, states[n]);
          if (drawn[n - 1] === states[n]) continue;
          drawn[n - 1] = states[n];
          buttons[n - 1].dataset.state = states[n];
          buttons[n - 1].textContent = WORDS[states[n]] || String(n);
        }

        // A performer reaches for the cat while she shows.
        const poses = {};
        for (const member of cast) poses[member.seat] = reach.has(member.seat) ? { armR: -2.5, armL: -0.4, bob: Math.sin(time * 14) * 2 } : {};
        if (hold) return { say: "Watch the six windows: tap the one with the cat", poses };
        if (!mine) return { say: due ? "They must tap the cat!" : "They watch for the cat", poses };
        const way = io.touch ? "" : " (or press its number)";
        if (due) return { say: `Tap the cat's window${way}!`, now: true, poses };
        return { say: dog ? "That is the dog: hands off!" : "Wait for the cat…", poses };
      },
      unmount() {
        document.removeEventListener("keydown", onKey);
        grid.remove();
      },
    };
  },
};
