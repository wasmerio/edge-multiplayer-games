// Right Door, browser half: the doors on the board, this player's clues and one key per door in the panel.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, WARM, WOOD, shade } from "../../art/theme.js";
import { lane, stretch } from "../../kit/widgets.js";
import { TAG } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));
const PAINT = ["#e84a5f", "#4d8dff", "#52b788", "#ffc94d"];
const DOOR = { y: 158, w: 40, h: 86 };
const doorX = (i, count) => 430 + (i - (count - 1) / 2) * Math.min(88, 400 / count);

// One door: its colour has its own pane shape, a wreath hangs on it, a lamp burns over it.
function drawDoor(surface, layer, { x, door, number, alpha, lit, chosen }) {
  const { y, w, h } = DOOR;
  const glass = shade(PAINT[door.colour], 0.65);
  if (lit) surface.box(layer, { x: x - w / 2 - 7, y: y - 7, w: w + 14, h: h + 11, radius: 8, colour: GOLD, stroke: 4, glow: { colour: GOLD, blur: 16 } });
  else if (chosen) surface.box(layer, { x: x - w / 2 - 7, y: y - 7, w: w + 14, h: h + 11, radius: 8, colour: INK, stroke: 3 });
  surface.box(layer, { x: x - w / 2 - 3, y: y - 3, w: w + 6, h: h + 3, radius: 5, colour: WOOD, alpha });
  surface.box(layer, { x: x - w / 2, y, w, h, radius: 3, colour: PAINT[door.colour], alpha });
  const py = y + 20;
  if (door.colour === 0) surface.disc(layer, { x, y: py, r: 9, colour: glass, alpha });
  else if (door.colour === 1) surface.box(layer, { x: x - 8, y: py - 8, w: 16, h: 16, colour: glass, alpha });
  else if (door.colour === 2) surface.poly(layer, { points: [{ x, y: py - 11 }, { x: x + 11, y: py }, { x, y: py + 11 }, { x: x - 11, y: py }], colour: glass, alpha });
  else surface.poly(layer, { points: [{ x, y: py - 10 }, { x: x + 11, y: py + 9 }, { x: x - 11, y: py + 9 }], colour: glass, alpha });
  surface.disc(layer, { x: x + 13, y: y + 76, r: 2.5, colour: INK, alpha });
  if (door.wreath) {
    surface.disc(layer, { x, y: y + 54, r: 10, colour: "#1f7a4a", stroke: 7, alpha });
    surface.disc(layer, { x, y: y + 64, r: 3.5, colour: "#ffffff", alpha });
  }
  if (door.lamp) {
    surface.box(layer, { x: x - 1.5, y: y - 10, w: 3, h: 8, colour: WOOD, alpha });
    surface.disc(layer, { x, y: y - 17, r: 8, colour: WARM, alpha, glow: { colour: WARM, blur: 14 } });
  }
  surface.text(layer, { x, y: y + h + 17, value: String(number), size: 19, weight: 900, align: "center", baseline: "middle", colour: lit ? GOLD : INK, outline: OUTLINE, alpha });
}

export default {
  id: "right-door",
  name: "Right Door",
  hint: () => "The parcel is for one door only. I told each of you something.",
  how: "Each of you gets a clue about the right door. Share them, then all tap that door's number.",
  button: "PICK",

  mount(io) {
    const { rounds, cast: size, span, level } = io.spec;
    const performs = io.role === "cast";
    const title = live("line right-door-title");
    const clues = el("ul", "right-door-clues");
    const keys = el("div", "right-door-keys");
    io.panel.replaceChildren(title.node, clues, keys);
    let shown = -1;
    let chosen = 0;
    let lit = -1;
    let buttons = [];

    // A new round: this player's share of the clues, and a key for every door.
    function build(round) {
      const share = Math.min(size, round.clues.length);
      const own = level === 0 ? round.clues : performs ? round.clues.filter((_, k) => k % size === io.place % share) : [];
      title.set(own.length ? `Your clue${own.length > 1 ? "s" : ""}: the right door…` : `The carollers hold ${round.clues.length} clue${round.clues.length > 1 ? "s" : ""} to the right door.`);
      clues.replaceChildren(...own.map((text) => el("li", "", text)));
      buttons = performs ? round.doors.map((_, i) => {
        const button = el("button", "", String(i + 1));
        button.type = "button";
        button.addEventListener("click", () => { chosen = i + 1; });
        return button;
      }) : [];
      keys.replaceChildren(...buttons);
      lit = -1;
    }

    return {
      frame({ shared, cast, mine, surface, layer, hold }) {
        const index = Math.min(shared.round ?? 0, rounds.length - 1);
        const round = rounds[index];
        if (index !== shown) { shown = index; chosen = 0; build(round); }
        const reveal = !hold && (shared.mode === 1 || shared.round >= rounds.length);
        if (performs && !hold) io.signal("pick", chosen ? index * TAG + chosen : 0);
        const picked = reveal ? mine?.slots.pick ?? 0 : chosen || (mine?.slots.pick ?? 0);
        if (picked !== lit) { lit = picked; buttons.forEach((button, i) => { button.dataset.on = i + 1 === picked ? "1" : "0"; }); }

        lane(surface, layer, { label: "TIME", colour: reveal ? INK : GOLD });
        const left = hold ? 1 : reveal ? 0 : 1 - shared.at / span;
        if (left > 0.01) stretch(surface, layer, { from: 0, to: left, colour: GOLD });
        if (rounds.length > 1) surface.text(layer, { x: 612, y: 105, value: `${index + 1}/${rounds.length}`, size: 16, weight: 800, baseline: "middle", colour: INK, outline: OUTLINE });
        const count = round.doors.length;
        round.doors.forEach((door, i) => drawDoor(surface, layer, {
          x: doorX(i, count), door, number: i + 1, alpha: reveal && i !== round.answer ? 0.35 : 1, lit: reveal && i === round.answer, chosen: !reveal && picked === i + 1,
        }));
        const gap = Math.min(13, 50 / cast.length);
        cast.forEach((member, k) => {
          if (!member.slots.pick) return;
          surface.disc(layer, { x: doorX(member.slots.pick - 1, count) + (k - (cast.length - 1) / 2) * gap, y: DOOR.y + DOOR.h + 36, r: 5.5, colour: member.colour, glow: { colour: member.colour, blur: 8 } });
        });

        const poses = Object.fromEntries(cast.map((member) => [member.seat, member.slots.pick ? { armR: 2.5 } : {}]));
        const answer = round.answer + 1;
        if (hold) return { say: "Read your clue, then tap the right door's number", poses };
        if (reveal) return { say: performs && picked === answer ? `Yes! Door ${answer} is the right door` : `Door ${answer} was the right door`, poses };
        if (!performs) return { say: "They work out which door is right", poses };
        if (picked) return { say: cast.length > 1 ? `You chose door ${picked}: all must tap the same door` : `You chose door ${picked}`, poses };
        return { say: cast.length > 1 ? "Share your clues, then all tap the right door's number" : "Tap the number of the right door", now: true, poses };
      },
      unmount() {},
    };
  },
};
