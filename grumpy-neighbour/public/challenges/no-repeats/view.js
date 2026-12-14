// No Repeats, browser half: the gifts as cards in the panel, the turns as stretches of the lane.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { lamps, lane, sign, stretch } from "../../kit/widgets.js";
import { RESULT, encode } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const MISS = "#ff8a5c";
const GIFTS = [["🧸", "Bear"], ["🚂", "Train"], ["⚽", "Ball"], ["🎸", "Guitar"], ["📚", "Books"], ["🧦", "Socks"], ["🕯️", "Candle"], ["🍪", "Cookie"], ["🎨", "Paints"], ["⛸️", "Skates"], ["🪁", "Kite"], ["🎺", "Horn"]];
// Level 3 shows look-alikes: wrapped boxes that differ only in paper and ribbon.
const WRAPS = [["#d64545", "red"], ["#2e9e6b", "green"], ["#3f7fd6", "blue"], ["#8e5bd0", "purple"]];
const RIBBONS = [["#ffd166", "gold"], ["#f4f1e8", "white"], ["#ff8fab", "pink"]];
const SAID = { [RESULT.FRESH]: ["NEW!", "A new gift! Now the cards shuffle"], [RESULT.REPEAT]: ["REPEAT!", "That gift was picked before"], [RESULT.SLOW]: ["TOO SLOW!", "Too slow: that costs a life"] };

function cardOf(spec, id) {
  const picture = spec.deck[id - 1];
  const button = el("button", "no-repeats-card");
  button.type = "button";
  if (!spec.alike) { button.append(el("span", "no-repeats-pic", GIFTS[picture][0]), el("span", "no-repeats-word", GIFTS[picture][1])); return button; }
  const [wrap, ribbon] = [WRAPS[picture % WRAPS.length], RIBBONS[Math.floor(picture / WRAPS.length)]];
  const box = el("span", "no-repeats-box");
  box.style.setProperty("--wrap", wrap[0]);
  box.style.setProperty("--ribbon", ribbon[0]);
  button.setAttribute("aria-label", `${wrap[1]} gift, ${ribbon[1]} ribbon`);
  button.append(box);
  return button;
}

export default {
  id: "no-repeats",
  name: "No Repeats",
  hint: () => "Bring me something each. The same thing twice and I shut the door.",
  how: "Take turns to tap a gift nobody has picked yet. The cards shuffle after every pick, so remember what is gone.",
  button: "PICK",

  mount(io) {
    const { spec } = io;
    const performs = io.role === "cast";
    const grid = el("div", "no-repeats-grid");
    grid.style.setProperty("--cols", spec.cards === 9 ? "3" : "4");
    if (io.touch) grid.classList.add("no-repeats-big");
    const cards = Array.from({ length: spec.cards }, (_, i) => cardOf(spec, i + 1));
    const tally = live("line tally");
    io.panel.replaceChildren(grid, tally.node);
    let chosen = null;
    let open = -1;
    let laid = -1;
    let drawn = "";
    cards.forEach((button, i) => button.addEventListener("click", () => { if (open >= 0) chosen = { turn: open, card: i + 1 }; }));

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const turn = hold ? 0 : Math.min(shared.turn, spec.turns - 1);
        const result = hold ? RESULT.NONE : shared.result;
        const owner = cast.length ? cast[turn % cast.length] : null;
        const myTurn = Boolean(mine) && owner?.seat === mine.seat;
        open = performs && myTurn && !hold && !result ? turn : -1;
        if (chosen && chosen.turn !== turn) chosen = null;
        if (performs && !hold) io.signal("pick", chosen ? encode(chosen.turn, chosen.card) : 0);

        if (laid !== turn) { laid = turn; grid.replaceChildren(...spec.orders[turn].map((id) => cards[id - 1])); }
        const mask = hold ? 0 : shared.mask;
        const sig = [turn, result, shared.card, open, chosen?.card ?? 0, spec.level ? 0 : mask].join(":");
        if (sig !== drawn) {
          drawn = sig;
          grid.dataset.open = open >= 0 ? "1" : "0";
          cards.forEach((button, i) => {
            const shown = result && shared.card === i + 1;
            button.dataset.state = shown ? (result === RESULT.FRESH ? "fresh" : "repeat") : !result && chosen?.card === i + 1 ? "chosen" : !spec.level && mask & (1 << i) ? "picked" : "";
          });
        }
        const slips = hold ? 0 : shared.slips;
        tally.set(`Gifts ${hold ? 0 : shared.fresh} of ${spec.turns} · ${spec.lives > 1 ? `Lives ${Math.max(0, spec.lives - slips)} of ${spec.lives}` : "No slips allowed"}`);

        lane(surface, layer, { label: "GIFTS", colour: GOLD });
        for (let i = 0; i < spec.turns; i++) {
          const from = i / spec.turns;
          const to = (i + 1) / spec.turns;
          if (!hold && (i < turn || (i === turn && result))) { stretch(surface, layer, { from, to, colour: shared.hits & (1 << i) ? GOLD : MISS }); continue; }
          stretch(surface, layer, { from, to, colour: INK, alpha: 0.15 });
          // The open turn's stretch runs down like a fuse.
          const left = 1 - shared.at / (spec.span - spec.close);
          if (!hold && i === turn && left > 0) stretch(surface, layer, { from, to: from + (to - from) * left, colour: INK, alpha: 0.7 });
        }
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member === owner });

        if (hold) return { say: "Tap a gift nobody has picked yet" };
        const poses = owner ? { [owner.seat]: { armR: result === RESULT.FRESH ? 2.6 : 1.7 } } : {};
        if (result) {
          sign(surface, layer, { text: SAID[result][0], colour: result === RESULT.FRESH ? GOLD : MISS });
          return { say: SAID[result][1], poses };
        }
        if (myTurn) {
          sign(surface, layer, { text: chosen ? "PICKED" : "PICK!", colour: GOLD, loud: !chosen, time });
          return { say: "Tap a gift nobody has picked yet", now: !chosen, poses };
        }
        sign(surface, layer, { text: mine && owner ? `${owner.name.slice(0, 10).toUpperCase()} PICKS` : "THEIR PICK", colour: INK });
        return { say: mine ? "Watch and remember what they pick" : "They pick gifts: no gift twice", poses };
      },
      unmount() {},
    };
  },
};
