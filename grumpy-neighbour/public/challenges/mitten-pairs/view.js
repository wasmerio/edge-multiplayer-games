// Mitten Pairs, browser half: the washing line on the board, the same mittens to tap in the panel.
import { el, live, sheet } from "../../kit/panel.js";
import { DARK, GOLD, INK, PALETTE, PINE, WOOD } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";
import { tapOf } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const GLYPHS = ["●", "▲", "■", "★", "◆", "✚"];
const COLOURS = [PALETTE[0], PALETTE[3], PALETTE[5], PALETTE[6], PALETTE[4], PALETTE[2]];
const BACK = "#5a6482";
const faceOf = (card) => ({ glyph: GLYPHS[card % 6], colour: COLOURS[Math.floor(card / 6)] });

// One mitten hanging from the line by its cuff. state: "down", "open" or "kept".
function mitten(surface, layer, { x, y, face, state }) {
  const colour = state === "down" ? BACK : face.colour;
  surface.box(layer, { x: x - 2, y: y - 5, w: 4, h: 9, radius: 1, colour: WOOD });
  surface.disc(layer, { x: x - 14, y: y + 20, r: 6, colour });
  surface.box(layer, { x: x - 13, y: y + 6, w: 26, h: 30, radius: 11, colour, glow: state === "kept" ? { colour: GOLD, blur: 12 } : undefined });
  surface.box(layer, { x: x - 13, y, w: 26, h: 9, radius: 3, colour: INK, alpha: state === "down" ? 0.55 : 1 });
  surface.text(layer, { x, y: y + 22, value: state === "down" ? "?" : face.glyph, size: 17, weight: 900, align: "center", baseline: "middle", colour: state === "down" ? INK : DARK, alpha: state === "down" ? 0.6 : 1 });
}

export default {
  id: "mitten-pairs",
  name: "Mitten Pairs",
  hint: () => "My mittens are all muddled. Pair them up.",
  how: "Look where the mittens hang. Then take turns: tap two mittens that match.",
  button: "FLIP",

  mount(io) {
    const { cards, pairs, turns, span, peek } = io.spec;
    const faces = cards.map(faceOf);
    const cols = cards.length > 6 ? cards.length / 2 : cards.length;
    const performs = io.role === "cast";
    const tally = live("line tally");
    const now = { mine: false, up: 0, picks: 0 };
    let count = 0;
    let value = 0;
    const grid = el("div", "mitten-pairs-grid");
    grid.style.setProperty("--mitten-pairs-cols", String(cols));
    const buttons = cards.map((_, i) => {
      const button = el("button", "mitten-pairs-btn", "?");
      button.type = "button";
      button.addEventListener("click", () => {
        if (!now.mine || now.picks >= 2 || (now.up >> i) & 1) return;
        count += 1;
        value = tapOf(count, i);
      });
      grid.append(button);
      return button;
    });
    io.panel.replaceChildren(...(performs ? [grid] : []), tally.node);

    return {
      frame({ shared, cast, mine, surface, layer, hold }) {
        const looking = hold || shared.turn === 0;
        const over = !hold && (shared.turn === 255 || shared.found >= pairs);
        const owner = looking || over || !cast.length ? null : cast[(shared.turn - 1) % cast.length];
        const up = looking ? 0 : shared.open | shared.kept;
        const picks = looking ? 0 : shared.picks;
        Object.assign(now, { mine: Boolean(owner && mine && owner.seat === mine.seat), up, picks });
        if (performs && !hold) io.signal("pick", value);

        const stateOf = (i) => (looking ? "open" : (shared.kept >> i) & 1 ? "kept" : (shared.open >> i) & 1 ? "open" : "down");
        buttons.forEach((button, i) => {
          const state = stateOf(i);
          const tappable = now.mine && picks < 2 && state === "down" ? "1" : "0";
          if (button.dataset.live !== tappable) button.dataset.live = tappable;
          if (button.dataset.state === state) return;
          button.dataset.state = state;
          button.textContent = state === "down" ? "?" : faces[i].glyph;
          button.style.color = state === "down" ? "" : faces[i].colour;
        });
        tally.set(looking ? `${pairs} pairs to find in ${turns} turns` : `Pairs ${shared.found}/${pairs} · turn ${Math.min(shared.turn, turns)} of ${turns}`);

        lane(surface, layer, { label: looking ? "LOOK" : "TURN", colour: now.mine ? GOLD : INK });
        if (!over) stretch(surface, layer, { from: 0, to: hold ? 1 : shared.left / (looking ? peek : span), colour: now.mine ? GOLD : looking ? PINE : INK, alpha: 0.8 });
        const rows = cards.length / cols;
        const step = Math.min(56, 440 / cols);
        for (let row = 0; row < rows; row++) {
          const y = rows > 1 ? 214 + row * 44 : 232;
          surface.trail(layer, { x: 426 - (cols * step) / 2, y }, { x: 426 + (cols * step) / 2, y }, { colour: INK, width: 2 });
          for (let col = 0; col < cols; col++) {
            const i = row * cols + col;
            mitten(surface, layer, { x: 426 + (col - (cols - 1) / 2) * step, y, face: faces[i], state: stateOf(i) });
          }
        }

        if (hold) return { say: "Look where each pair hangs" };
        const poses = owner ? { [owner.seat]: { armR: 2.4, mouth: picks >= 2 && !shared.open ? 0.8 : 0 } } : {};
        if (looking) {
          sign(surface, layer, { text: "REMEMBER", colour: PINE });
          return { say: "Remember where each pair hangs" };
        }
        if (over) {
          sign(surface, layer, { text: shared.found >= pairs ? "ALL PAIRED!" : "TIME IS UP", colour: GOLD });
          return { say: shared.found >= pairs ? "Every pair is found" : "The turns are used up" };
        }
        const paired = picks >= 2 && !shared.open;
        if (picks >= 2) sign(surface, layer, { text: paired ? "A PAIR!" : "NO PAIR", colour: paired ? GOLD : INK });
        else sign(surface, layer, { text: now.mine ? "YOUR TURN" : `${owner.name.slice(0, 8).toUpperCase()}'S TURN`, colour: now.mine ? GOLD : INK });
        if (picks >= 2) return { say: paired ? "A pair! It stays up" : "No pair: remember these two", poses };
        if (now.mine) return { say: picks ? "Tap the mitten that matches it" : "Your turn: tap two mittens that match", now: true, poses };
        return { say: mine ? `${owner.name} flips two: watch and remember` : "They flip two mittens at a time", poses };
      },
      unmount() {},
    };
  },
};
