// Window Lights, browser half: the windows in the panel light up in order, then are tapped back.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, PINE, WARM } from "../../art/theme.js";
import { cursor, lane, mark, sign } from "../../kit/widgets.js";
import { LEAD, litAt } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));
const MISS = "#ff8a5c";

export default {
  id: "window-lights",
  name: "Window Lights",
  hint: () => "I switch my lights on in a certain order. Not that you would notice.",
  how: "Watch the windows light up one by one. When they go dark, tap the same windows in the same order.",
  button: "TAP",

  mount(io) {
    const performs = io.role === "cast";
    const verb = io.touch ? "Tap" : "Click";
    let taps = 0;
    let sent = 0;
    let open = false;
    const tap = (i) => {
      if (!open) return;
      taps += 1;
      sent = (taps & 31) * 8 + i + 1;
    };
    const house = el("div", "window-lights-house");
    house.style.setProperty("--cols", io.spec.windows === 4 ? "2" : "3");
    const panes = Array.from({ length: io.spec.windows }, (_, i) => {
      const pane = el("button", "window-lights-pane", String(i + 1));
      pane.type = "button";
      pane.addEventListener("pointerdown", () => tap(i));
      house.append(pane);
      return pane;
    });
    const tally = live("line tally");
    io.panel.replaceChildren(house, tally.node);
    const onKey = (event) => { const i = Number(event.key) - 1; if (Number.isInteger(i) && i >= 0 && i < panes.length) tap(i); };
    if (performs) document.addEventListener("keydown", onKey);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const phrase = io.spec.phrases[Math.min(shared.phrase, io.spec.phrases.length - 1)];
        // Whose taps the board shows: this player's when they perform, else the first performer's.
        const slots = (mine ?? cast[0])?.slots ?? { hits: 0, got: 0, state: 0, last: 0 };
        const watching = hold || shared.mode === 0;
        if (performs && !hold) io.signal("pick", sent);
        open = performs && !watching && slots.state === 0;
        if (house.dataset.open !== String(Number(open))) house.dataset.open = String(Number(open));
        const lit = watching && !hold ? litAt(io.spec, phrase, shared.cursor) : -1;
        panes.forEach((pane, i) => {
          const state = lit >= 0 && phrase.order[lit] === i ? "lit" : !watching && slots.last === i + 1 ? (slots.state === 2 ? "miss" : "hit") : "dark";
          if (pane.dataset.state !== state) pane.dataset.state = state;
        });
        tally.set(count(cast, mine, (member) => `${member.slots.hits}/${io.spec.wanted}`));

        const n = phrase.order.length;
        lane(surface, layer, { label: watching ? "WATCH" : "TAP", colour: watching ? INK : GOLD });
        phrase.order.forEach((_, i) => {
          const on = LEAD + i * io.spec.step;
          if (watching) mark(surface, layer, { at: (on + io.spec.lit / 2) / phrase.show, state: !hold && shared.cursor >= on ? "shown" : "wait", colour: WARM });
          else mark(surface, layer, { at: (i + 0.5) / n, state: i < slots.got ? "done" : slots.state === 2 ? "past" : "todo", time });
        });
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / Math.max(1, shared.span), colour: watching ? INK : GOLD });

        const poses = {};
        if (!watching) for (const member of cast) {
          const { state, got } = member.slots;
          poses[member.seat] = state === 1 ? { armL: 2.6, armR: 2.6, mouth: 0.8 } : state === 2 ? { armL: 1.6, armR: 0.2 } : { armR: 1.9 + Math.sin(time * 9 + got) * 0.25 };
        }
        if (hold) return { say: "Watch which windows light up, and in which order" };
        if (watching) {
          sign(surface, layer, { text: phrase.back ? "BACKWARDS" : "WATCH", colour: phrase.back ? WARM : INK });
          return { say: phrase.back ? "Watch: this time you tap them last to first" : "Watch the windows: remember the order", poses };
        }
        if (!mine) {
          sign(surface, layer, { text: "THEIR TURN", colour: GOLD });
          return { say: "They tap the windows back from memory", poses };
        }
        if (slots.state === 1) {
          sign(surface, layer, { text: "GOT IT!", colour: PINE });
          return { say: "All of them: well remembered", poses };
        }
        if (slots.state === 2) {
          sign(surface, layer, { text: "WRONG ONE", colour: MISS });
          return { say: "Wrong window: wait for the next lights", poses };
        }
        sign(surface, layer, { text: phrase.back ? "BACKWARDS!" : "TAP!", colour: GOLD, loud: true, time });
        return { say: phrase.back ? `${verb} the windows last to first (${slots.got}/${n})` : `${verb} the same windows in the same order (${slots.got}/${n})`, now: true, poses };
      },
      unmount() { document.removeEventListener("keydown", onKey); },
    };
  },
};
