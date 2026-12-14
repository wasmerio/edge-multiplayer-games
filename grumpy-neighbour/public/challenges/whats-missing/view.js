// What's Missing, browser half: the gifts on the board, the pictures to choose from in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";
import { codeOf } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const WRAP = ["#e84a5f", "#3fa66a", "#4d8dff", "#b072e8", "#f08c3a"];
const RIBBON = ["#ffffff", "#ffd94a", "#ff9ecb"];
const SIZE = [[44, 44], [34, 54], [56, 34]];
const lookOf = (kind) => ({ wrap: WRAP[Math.floor(kind / 9)], ribbon: RIBBON[Math.floor(kind / 3) % 3], shape: kind % 3 });

// Where gift `i` of `n` stands on the board: one row up to five, two rows beyond.
function place(i, n) {
  const cols = n <= 5 ? n : Math.ceil(n / 2);
  const row = Math.floor(i / cols);
  const inRow = row === 0 ? cols : n - cols;
  return { x: 450 + ((i % cols) - (inRow - 1) / 2) * 76, y: n <= 5 ? 230 : 196 + row * 64, k: n <= 5 ? 1.3 : 1 };
}

function gift(surface, layer, kind, { x, y, k = 1 }, { alpha = 1, lit = false } = {}) {
  const { wrap, ribbon, shape } = lookOf(kind);
  const w = SIZE[shape][0] * k;
  const h = SIZE[shape][1] * k;
  surface.box(layer, { x: x - w / 2, y: y - h, w, h, radius: 5, colour: wrap, alpha, glow: lit ? { colour: GOLD, blur: 18 } : undefined });
  surface.box(layer, { x: x - 4 * k, y: y - h, w: 8 * k, h, colour: ribbon, alpha });
  surface.box(layer, { x: x - w / 2, y: y - h / 2 - 4 * k, w, h: 8 * k, colour: ribbon, alpha });
  for (const dx of [-6, 6]) surface.disc(layer, { x: x + dx * k, y: y - h - 3 * k, r: 6 * k, colour: ribbon, alpha });
}

export default {
  id: "whats-missing",
  name: "What's Missing",
  hint: () => "Something has gone from under my tree. You tell me what.",
  how: "Remember the gifts under the tree. The lights flicker and one is gone: tap its picture.",
  button: "PICK",

  mount(io) {
    const ask = live("line whats-missing-ask");
    const row = el("div", "whats-missing-options");
    row.hidden = true;
    const tally = live("line tally");
    io.panel.replaceChildren(ask.node, row, tally.node);
    const performs = io.role === "cast";
    let shown = -1;
    let picks = [];
    let buttons = [];
    let drawn = "";
    let answering = false;

    function build(index) {
      const round = io.spec.rounds[index];
      shown = index;
      picks = [];
      drawn = "";
      buttons = round.options.map((kind, option) => {
        const button = el("button", "whats-missing-option");
        button.type = "button";
        button.disabled = !performs;
        button.setAttribute("aria-label", `Gift ${option + 1}`);
        const { wrap, ribbon, shape } = lookOf(kind);
        const picture = el("div", "whats-missing-gift");
        picture.dataset.shape = String(shape);
        picture.style.setProperty("--wrap", wrap);
        picture.style.setProperty("--ribbon", ribbon);
        button.append(picture);
        button.addEventListener("click", () => { if (answering && !picks.includes(option) && picks.length < round.answers.length) picks.push(option); });
        return button;
      });
      row.replaceChildren(...buttons);
    }

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const index = Math.min(shared.round, io.spec.rounds.length - 1);
        const round = io.spec.rounds[index];
        const need = round.answers.length;
        const mode = hold ? 0 : shared.mode;
        if (index !== shown) build(index);
        answering = performs && !hold && mode === 2;
        if (performs && !hold) {
          io.signal("pick", answering && picks.length > 0 ? codeOf(index, picks[0]) : 0);
          io.signal("pick2", answering && picks.length > 1 ? codeOf(index, picks[1]) : 0);
        }

        // Whose picks the panel shows: this player's when they perform, else the first performer's.
        const mask = (mine ?? cast[0])?.slots.mask ?? 0;
        const chosen = (option) => picks.includes(option) || (mask & (1 << option)) !== 0;
        const open = !hold && mode >= 2;
        const states = (open ? "open:" : "shut:") + buttons.map((_, option) => (!open ? "" : mode === 3 ? (round.answers.includes(option) ? "right" : chosen(option) ? "wrong" : "") : chosen(option) ? "picked" : "")).join(",");
        if (states !== drawn) {
          drawn = states;
          row.hidden = !open;
          states.split(":")[1].split(",").forEach((state, option) => { buttons[option].dataset.state = state; });
        }
        ask.set(!open ? "Remember the gifts under the tree" : mode === 3 ? "This is what was taken" : need === 1 ? "Which gift is gone?" : "Which two gifts are gone?");
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${io.spec.total}`));

        const part = hold ? 0 : shared.cursor / Math.max(1, shared.span);
        const all = round.gifts.length;
        if (hold || mode <= 1) {
          lane(surface, layer, { label: "LOOK", colour: INK });
          if (hold) return { say: "Remember the gifts: one will be taken" };
          if (mode === 0) stretch(surface, layer, { from: 0, to: part, colour: INK });
          const alpha = mode === 0 ? 1 : Math.floor(time * 16) % 2 ? 0.45 : 0.08;
          round.gifts.forEach((kind, i) => gift(surface, layer, kind, place(i, all), { alpha }));
          if (mode === 0) return { say: need === 1 ? "Remember every gift: one will be taken" : "Remember every gift: two will be taken" };
          sign(surface, layer, { text: "LIGHTS OUT!", colour: INK });
          return { say: "The lights flicker…" };
        }
        if (mode === 2) {
          lane(surface, layer, { label: "PICK", colour: GOLD });
          stretch(surface, layer, { from: 0, to: part, colour: GOLD });
          round.after.forEach((slot, i) => {
            const at = place(i, round.after.length);
            if (slot >= 0) gift(surface, layer, round.gifts[slot], at);
            else surface.text(layer, { x: at.x, y: at.y - 22, value: "?", size: 40, weight: 900, align: "center", baseline: "middle", colour: GOLD, outline: OUTLINE });
          });
          const poses = Object.fromEntries(cast.filter((member) => member.slots.mask).map((member) => [member.seat, { armR: 2.5 }]));
          if (!mine) return { say: need === 1 ? "They pick the gift that is gone" : "They pick the two gifts that are gone", poses };
          if (buttons.filter((_, option) => chosen(option)).length >= need) return { say: "Picked! Wait for the lights", poses };
          return { say: need === 1 ? "Tap the picture of the gift that is gone" : "Tap the pictures of the two gifts that are gone", now: true, poses };
        }
        lane(surface, layer, { label: "GONE", colour: PINE });
        round.gifts.forEach((kind, i) => gift(surface, layer, kind, place(i, all), round.gone.includes(i) ? { lit: true } : { alpha: 0.4 }));
        return { say: need === 1 ? "The glowing gift was taken" : "The glowing gifts were taken" };
      },
      unmount() {},
    };
  },
};
