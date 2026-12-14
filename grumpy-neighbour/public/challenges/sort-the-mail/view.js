// Sort the Mail, browser half: the pile lies in the panel as envelopes to tap, the board says which end goes first.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD } from "../../art/theme.js";
import { lane, mark, sign, stretch } from "../../kit/widgets.js";
import { pileAt } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));
const HIGH = "#ff8a5c";

export default {
  id: "sort-the-mail",
  name: "Sort the Mail",
  hint: () => "The postman dropped my letters. They were in order!",
  how: "Tap the envelopes in order, lowest number first. When the sign says HIGHEST FIRST, start from the highest.",
  button: "SORT",

  mount(io) {
    const { spec } = io;
    const performs = io.role === "cast";
    const rule = live("line sort-the-mail-rule");
    const grid = el("div", "sort-the-mail-pile");
    const tally = live("line tally");
    io.panel.replaceChildren(rule.node, grid, tally.node);
    let buttons = [];
    let shown = null;
    let drawn = "";
    let open = false;
    let local = 0;
    let lead = 0;
    let pick = 0;
    let count = 0;
    let wrong = 0;
    let flash = 0;

    const tap = (id) => {
      if (!open) return;
      pick = id;
      count = (count % 255) + 1;
      if (id === spec.order[local]) { local += 1; lead = 0; } else { wrong = id; flash = 0.3; }
    };
    const deal = (pile) => {
      shown = pile;
      drawn = "";
      buttons = pile.nums.map((number, i) => {
        const button = el("button", "sort-the-mail-env", String(number));
        button.type = "button";
        button.disabled = !performs;
        button.addEventListener("pointerdown", () => tap(pile.from + i));
        return button;
      });
      grid.replaceChildren(...buttons);
    };

    return {
      frame({ shared, cast, surface, layer, time, dt, hold }) {
        const host = hold ? 0 : shared.next;
        // A tap shows at once; one the host does not confirm within a second is taken back.
        if (local > host && lead < 1) lead += dt; else { local = host; lead = 0; }
        const done = local >= spec.total;
        const pile = pileAt(spec, local);
        open = performs && !hold && !done;
        if (pile !== shown) deal(pile);
        flash = Math.max(0, flash - dt);
        const state = `${local}:${flash > 0 ? wrong : 0}`;
        if (state !== drawn) {
          drawn = state;
          buttons.forEach((button, i) => {
            const id = pile.from + i;
            button.dataset.state = spec.order.indexOf(id) < local ? "gone" : flash > 0 && wrong === id ? "wrong" : "todo";
          });
        }
        if (performs && !hold) { io.signal("pick", pick); io.signal("count", count); }

        const high = pile.desc ? "1" : "0";
        if (rule.node.dataset.high !== high) rule.node.dataset.high = high;
        rule.set(done ? "All sorted!" : pile.desc ? "Highest number first ↘" : "Lowest number first ↗");
        tally.set(`${local} of ${spec.total} sorted`);

        lane(surface, layer, { label: "MAIL", colour: GOLD });
        if (local > 0) stretch(surface, layer, { from: 0, to: local / spec.total, colour: GOLD });
        for (const each of spec.piles) mark(surface, layer, { at: each.end / spec.total, state: local >= each.end ? "done" : "todo" });
        if (done) {
          sign(surface, layer, { text: "ALL SORTED!", colour: GOLD });
          return { say: "All the mail is in order" };
        }
        sign(surface, layer, { text: pile.desc ? "HIGHEST ↘" : "LOWEST ↗", colour: pile.desc ? HIGH : GOLD });
        if (hold) return { say: "Tap the envelopes, lowest number first" };
        if (!performs) return { say: "They sort the mail" };
        // A performer's caroller leafs through the pile.
        const poses = Object.fromEntries(cast.map((member) => [member.seat, { armR: 1.5 + Math.sin(time * 7 + member.seat) * 0.3 }]));
        return { say: pile.desc ? "Tap the highest number left" : "Tap the lowest number left", now: true, poses };
      },
      unmount() {},
    };
  },
};
