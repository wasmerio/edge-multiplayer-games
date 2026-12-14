// Whose Parcel, browser half: the parcel on the board, three doors with sample parcels in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { cursor, lane, stretch } from "../../kit/widgets.js";
import { encode } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const COLOURS = ["#e84a5f", "#4d8dff", "#52b788"];
const MISS = "#ff8a5c";
const RIBBON = "#ffd166";
const SIZE = [[72, 72], [76, 76], [100, 56]];

function drawParcel(surface, layer, [colour, shape, ribbons], x, y, alpha = 1) {
  const [w, h] = SIZE[shape];
  if (shape === 1) surface.disc(layer, { x, y, r: w / 2, colour: COLOURS[colour], alpha });
  else surface.box(layer, { x: x - w / 2, y: y - h / 2, w, h, radius: 6, colour: COLOURS[colour], alpha });
  if (ribbons > 0) surface.trail(layer, { x, y: y - h / 2 }, { x, y: y + h / 2 }, { colour: RIBBON, width: 9 });
  if (ribbons > 1) surface.trail(layer, { x: x - w / 2, y }, { x: x + w / 2, y }, { colour: RIBBON, width: 9 });
}

export default {
  id: "whose-parcel",
  name: "Whose Parcel",
  hint: () => "Every parcel has its door. I will not tell you which. Watch my face.",
  how: "Tap the door each parcel belongs to. The neighbour nods or frowns, so work out what matches.",
  button: "DOOR",

  mount(io) {
    const performs = io.role === "cast";
    const doors = io.spec.samples.map((look, door) => {
      const box = el("span", "parcel-box");
      box.style.setProperty("--c", COLOURS[look[0]]);
      box.dataset.shape = look[1];
      box.dataset.ribbon = look[2];
      const button = el("button", "parcel-door");
      button.type = "button";
      button.disabled = !performs;
      button.append(box, el("span", "", `Door ${door + 1}`));
      return button;
    });
    const row = el("div", "parcel-doors");
    row.append(...doors);
    const tally = live("line tally");
    io.panel.replaceChildren(row, tally.node);

    let sent = 0;
    let counter = 0;
    let armed = false;
    const choose = (door) => { if (performs && armed && !sent) sent = encode(++counter, door); };
    const handlers = doors.map((button, door) => { const on = () => choose(door); button.addEventListener("click", on); return on; });
    const keys = (event) => { if (event.key >= "1" && event.key <= "3") choose(Number(event.key) - 1); };
    window.addEventListener("keydown", keys);
    let shown = -1;
    let lastIndex = -1;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const n = io.spec.parcels.length;
        const index = Math.min(n, shared.index);
        const parcel = hold ? io.spec.parcels[0] : io.spec.parcels[index];
        const seen = mine ?? cast[0];
        const door = seen?.slots.door ?? 0;
        const mark = seen?.slots.mark ?? 0;
        armed = !hold && index < n && mark === 0;
        if (index !== lastIndex) { lastIndex = index; sent = 0; }
        if (performs && !hold) io.signal("pick", sent);
        if (door !== shown) { shown = door; doors.forEach((button, i) => { button.dataset.pick = door === i + 1 ? String(mark) : ""; }); }
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${io.spec.scored}`));

        lane(surface, layer, { label: "PARCEL", colour: GOLD });
        stretch(surface, layer, { from: 0, to: hold ? 1 : Math.min(1, shared.cursor / io.spec.span), colour: mark ? (mark === 1 ? PINE : MISS) : GOLD, alpha: 0.8 });
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / io.spec.span });
        if (!parcel || index >= n) return { say: "All parcels delivered" };
        const y = 200 + (armed ? Math.sin(time * 6) * 3 : 0);
        drawParcel(surface, layer, parcel.look, 400, y, mark ? 0.85 : 1);
        if (mark) {
          surface.text(layer, { x: 400, y: 268, value: mark === 1 ? "NOD!" : "FROWN", size: 34, weight: 900, align: "center", baseline: "middle", colour: mark === 1 ? PINE : MISS, outline: OUTLINE });
        } else if (!hold) {
          surface.text(layer, { x: 400, y: 268, value: "WHICH DOOR?", size: 26, weight: 900, align: "center", baseline: "middle", colour: INK, outline: OUTLINE });
        }
        const poses = mark ? { [io.seat]: { armR: mark === 1 ? -2.4 : -0.4, bob: 0.3 } } : undefined;
        if (hold) return { say: "Each parcel belongs to one door: tap it, then watch the neighbour's face" };
        if (!performs) return { say: "They deliver the parcels", poses };
        return { say: mark ? (mark === 1 ? "A nod: that is the right door" : "A frown: try another feature next time") : "Tap the door this parcel belongs to", now: armed && shared.cursor < 12, poses };
      },
      unmount() {
        window.removeEventListener("keydown", keys);
        doors.forEach((button, i) => button.removeEventListener("click", handlers[i]));
      },
    };
  },
};
