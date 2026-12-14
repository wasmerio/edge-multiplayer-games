// Wish List, browser half: the list in the panel, the next key as the big word on the board.
import { el, live, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";

export default {
  id: "wishlist",
  name: "Wish List",
  hint: () => "I lost my wish list, but I remember every word of it.",
  how: "Type the words of the wish list, letter by letter. A wrong key does not count.",
  button: "TYPE",

  mount(io) {
    const list = el("p", "wish");
    // Letters are grouped by word, so a line breaks between words only.
    let word = null;
    const chars = [...io.spec.text].map((char) => {
      const span = el("span", "ch", char === " " ? "␣" : char);
      if (char === " ") { list.append(span); word = null; return span; }
      if (!word) { word = el("span", "word"); list.append(word); }
      word.append(span);
      return span;
    });
    const tally = live("line tally");
    io.panel.replaceChildren(list, tally.node);
    const performs = io.role === "cast";
    if (performs) {
      io.sensors.open("text", { target: io.spec.text });
      if (io.touch) io.panel.append(io.sensors.element("text"));
    }
    let drawn = -1;
    let misses = 0;
    let flash = 0;

    return {
      frame({ cast, mine, surface, layer, time, dt, hold }) {
        const local = performs && io.sensors.status("text") === "ready" ? io.sensors.read("text") : null;
        if (local && !hold) io.signal("typed", local.typed);
        const typed = local?.typed ?? (mine ?? cast[0])?.slots.typed ?? 0;
        if (typed !== drawn) {
          drawn = typed;
          chars.forEach((span, i) => { span.dataset.state = i < typed ? "done" : i === typed ? "next" : "todo"; });
        }
        if (local && local.wrong !== misses) { misses = local.wrong; flash = 0.25; }
        flash = Math.max(0, flash - dt);
        const wrong = flash > 0 ? "1" : "0";
        if (list.dataset.wrong !== wrong) list.dataset.wrong = wrong;
        tally.set(count(cast, mine, (member) => `${member.slots.typed}/${io.spec.total}`));

        lane(surface, layer, { label: "LIST", colour: GOLD });
        if (typed > 0) stretch(surface, layer, { from: 0, to: typed / io.spec.total, colour: GOLD });
        const next = io.spec.text[typed];
        if (!next) {
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "The whole list is typed" };
        }
        if (!performs) {
          sign(surface, layer, { text: "TYPING…", colour: INK });
          return { say: "They type the wish list" };
        }
        const name = next === " " ? "SPACE" : next.toUpperCase();
        sign(surface, layer, { text: name, colour: flash > 0 ? MISS : GOLD, loud: !hold, time });
        if (hold) return { say: "Type the letters you see, one by one" };
        return { say: next === " " ? "Press the space bar" : `Type the letter ${name}`, now: true };
      },
      unmount() {},
    };
  },
};
