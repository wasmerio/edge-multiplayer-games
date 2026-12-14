// Three Hats, browser half: the hats swap in the panel, where a tap picks one; the lane shows the round.
import { el, live, sheet, tally as line } from "../../kit/panel.js";
import { GOLD, INK, PINE } from "../../art/theme.js";
import { cursor, lamps, lane, sign, stretch } from "../../kit/widgets.js";
import { SHOW, count, encode, phaseOf, piesAfter } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));
const MISS = "#ff8a5c";
const LABEL = ["LOOK", "WATCH", "PICK", "LIFT"];
const ease = (p) => p * p * (3 - 2 * p);
const put = (node, key, value) => { if (node.dataset[key] !== value) node.dataset[key] = value; };

export default {
  id: "three-hats",
  name: "Three Hats",
  hint: () => "My pie is under a hat. Which hat?",
  how: "A mince pie hides under a hat, and the hats swap places. When they stop, tap the hat with the pie.",
  button: "PICK",

  mount(io) {
    const { spec } = io;
    const performs = io.role === "cast";
    const both = spec.pies > 1;
    let picked = 0;
    let round = 0;
    let open = false;
    let smooth = 0;
    const tap = (k) => {
      if (!performs || !open) return;
      picked = both ? picked ^ (1 << k) : 1 << k;
      if (count(picked) > spec.pies) picked = 1 << k;
    };
    const row = el("div", "three-hats-row");
    row.style.setProperty("--hats", spec.hats);
    put(row, "keys", performs && !io.touch ? "1" : "0");
    const hats = Array.from({ length: spec.hats }, (_, k) => {
      const hat = el("button", "three-hats-hat");
      hat.type = "button";
      hat.tabIndex = -1;
      hat.append(el("i", "three-hats-pie"), el("b", "three-hats-top"), el("span", "three-hats-key", String(k + 1)));
      hat.addEventListener("pointerdown", () => tap(k));
      row.append(hat);
      return hat;
    });
    const moved = hats.map(() => "");
    const tally = live("line tally");
    io.panel.replaceChildren(row, tally.node);
    const onKey = (event) => { const k = Number(event.key) - 1; if (k >= 0 && k < spec.hats) tap(k); };
    if (performs) document.addEventListener("keydown", onKey);

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const r = Math.min(shared.round, spec.rounds.length - 1);
        const data = spec.rounds[r];
        const at = hold ? 0 : shared.at;
        const phase = phaseOf(spec, at);
        if (r !== round || phase < 2) { round = r; picked = 0; }
        open = !hold && phase === 2;
        if (performs && !hold) io.signal("pick", picked ? encode(r, picked) : 0);
        const chosen = picked || (mine ?? cast[0])?.slots.pick || 0;
        smooth = Math.abs(at - smooth) > 3 ? at : Math.min(at + 1, smooth + dt * 30);

        // Two hats that swap pass each other, one over and one under.
        const step = Math.min(data.steps.length - 1, Math.max(0, Math.floor((smooth - SHOW) / spec.pace)));
        const p = phase === 1 ? ease(Math.max(0, Math.min(1, (smooth - SHOW - step * spec.pace) / spec.pace))) : 0;
        const shift = hats.map(() => "");
        if (p > 0 && p < 1) for (const [a, b] of data.steps[step]) {
          const arc = Math.sin(p * Math.PI) * 0.7;
          shift[a] = `translate(${(b - a) * p * 100}%, ${-arc}rem)`;
          shift[b] = `translate(${(a - b) * p * 100}%, ${arc}rem)`;
        }
        const pies = phase === 0 ? data.pies : phase === 3 ? data.answer : 0;
        hats.forEach((hat, k) => {
          if (shift[k] !== moved[k]) { moved[k] = shift[k]; hat.style.transform = shift[k]; }
          const bit = 1 << k;
          put(hat, "pie", pies & bit ? "1" : "0");
          put(hat, "up", pies & bit && (phase === 3 || at < SHOW - 8) ? "1" : "0");
          put(hat, "state", !(chosen & bit) ? "" : phase < 3 ? "picked" : data.answer & bit ? "right" : "wrong");
        });
        put(row, "open", open && performs ? "1" : "0");
        tally.set(line(cast, mine, (member) => `${count(member.slots.won)}/${spec.rounds.length}`));

        lane(surface, layer, { label: LABEL[phase], colour: phase === 2 ? GOLD : INK });
        stretch(surface, layer, { from: spec.pick / spec.span, to: spec.open / spec.span, colour: GOLD, alpha: phase === 2 ? 0.8 : 0.35 });
        cursor(surface, layer, { at: smooth / spec.span, colour: INK });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.pick > 0 });
        const poses = {};
        for (const member of cast) poses[member.seat] = member.slots.pick ? { armR: 2.5, mouth: 0.4 } : phase === 1 ? { bob: Math.sin(time * 7 + member.place) * 2 } : {};

        if (hold) return { say: both ? "Watch both pies, then tap their hats" : "Watch the pie, then tap its hat", poses };
        if (phase === 0) {
          sign(surface, layer, { text: "LOOK", colour: INK });
          return { say: both ? "Two pies: remember both hats" : "See which hat hides the pie", poses };
        }
        if (phase === 1) {
          sign(surface, layer, { text: "WATCH", colour: INK });
          return { say: both ? "Follow both hats with a pie" : "Keep your eye on the hat with the pie", poses };
        }
        if (phase === 2) {
          const due = Boolean(mine) && count(chosen) < spec.pies;
          sign(surface, layer, { text: !mine ? "THEIR PICK" : due ? "WHICH HAT?" : "PICKED", colour: GOLD, loud: due, time });
          if (!mine) return { say: "They pick a hat", poses };
          if (!due) return { say: "Picked. Tap another hat to change", poses };
          const hat = both ? "both hats with a pie" : "the hat with the pie";
          return { say: io.touch ? `Tap ${hat}` : `Click ${hat}, or press the number`, now: true, poses };
        }
        const right = chosen === data.answer;
        sign(surface, layer, { text: right ? "PIE!" : "NO PIE", colour: right ? PINE : MISS });
        return { say: right ? "Right: there is the pie" : "The pie was under the lifted hat", poses };
      },
      unmount() { document.removeEventListener("keydown", onKey); },
    };
  },
};
