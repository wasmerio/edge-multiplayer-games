// Odd One Out, browser half: the words are buttons in the panel, the lane is the time left to tap the stranger.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, PINE } from "../../art/theme.js";
import { lamps, lane, sign, stretch } from "../../kit/widgets.js";
import { pickOf } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

export default {
  id: "odd-one-out",
  name: "Odd One Out",
  hint: () => "One of these does not belong on my street. Rather like you.",
  how: "Three words belong together and one does not. Tap the one that does not belong before the time runs out.",
  button: "PICK",

  mount(io) {
    const performs = io.role === "cast";
    const rounds = io.spec.rounds;
    const now = { round: 0, open: false };
    const chosen = { round: -1, option: -1 };
    const choose = (option) => {
      if (!performs || !now.open || chosen.round === now.round || option >= io.spec.options) return;
      chosen.round = now.round;
      chosen.option = option;
    };
    const options = el("div", "odd-one-out-opts");
    const buttons = rounds[0].words.map((_, i) => {
      const button = el("button", "odd-one-out-opt");
      button.type = "button";
      button.addEventListener("click", () => choose(i));
      options.append(button);
      return button;
    });
    const tally = live("line tally");
    io.panel.replaceChildren(options, tally.node);
    const onKey = (event) => { if (/^[1-9]$/.test(event.key)) choose(Number(event.key) - 1); };
    if (performs && !io.touch) window.addEventListener("keydown", onKey);
    let drawn = "";

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const index = hold ? 0 : Math.min(shared.round, rounds.length - 1);
        const round = rounds[index];
        const reveal = !hold && shared.mode === 1;
        now.round = index;
        now.open = !hold && !reveal;
        const local = chosen.round === index ? chosen.option : -1;
        if (performs && !hold) io.signal("pick", local >= 0 ? pickOf(index, local) : 0);
        // Whose answer the buttons show: this player's when they perform, else the first performer's.
        const told = hold ? 0 : (mine ?? cast[0])?.slots.pick ?? 0;
        const pick = told > 0 ? told - 1 : local;

        const key = `${index}:${reveal}:${pick}:${hold}`;
        if (key !== drawn) {
          drawn = key;
          buttons.forEach((button, i) => {
            button.replaceChildren(...(performs && !io.touch ? [el("span", "odd-one-out-key", String(i + 1))] : []), round.words[i]);
            button.dataset.state = reveal ? (i === round.odd ? "odd" : i === pick ? "wrong" : "") : i === pick ? "picked" : "";
            button.disabled = !performs || !now.open || pick >= 0;
          });
        }
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${rounds.length} right`));

        lane(surface, layer, { label: "TIME", colour: reveal ? INK : GOLD });
        const left = hold ? 1 : shared.left / io.spec.ask;
        if (left > 0) stretch(surface, layer, { from: 0, to: left, colour: left < 0.25 ? "#ff8a5c" : GOLD });
        lamps(surface, layer, { cast, lit: (member) => member.slots.pick > 0 });
        const poses = Object.fromEntries(cast.map((member) => [member.seat, member.slots.pick > 0 ? { armR: 2.5, mouth: 0.4 } : { armR: 1.3 + Math.sin(time * 4) * 0.15 }]));

        if (hold) {
          sign(surface, layer, { text: "WHICH ONE?", colour: INK });
          return { say: "Three belong together: tap the one that does not", poses };
        }
        const odd = round.words[round.odd];
        if (reveal) {
          const right = pick === round.odd;
          sign(surface, layer, { text: odd.toUpperCase(), colour: right ? PINE : GOLD });
          if (!mine) return { say: `The odd one was: ${odd}`, poses };
          return { say: right ? `Right! The odd one was: ${odd}` : `The odd one was: ${odd}`, poses };
        }
        if (!mine) {
          sign(surface, layer, { text: "WHICH ONE?", colour: INK });
          return { say: "They look for the word that does not belong", poses };
        }
        if (pick >= 0) {
          sign(surface, layer, { text: "LOCKED IN", colour: INK });
          return { say: `You picked: ${round.words[pick]}`, poses };
        }
        sign(surface, layer, { text: "WHICH?", colour: GOLD, loud: true, time });
        return { say: io.touch ? "Tap the word that does not belong" : "Click the word that does not belong, or press its number", now: true, poses };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
