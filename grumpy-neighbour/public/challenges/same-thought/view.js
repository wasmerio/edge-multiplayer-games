// Same Thought, browser half: the question and its pictures in the panel, the count on the lane, who matched on the lamps.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { lamps, lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const LABEL = ["THINK", "PICK", "REVEAL"];
const wordOf = (option) => option.slice(option.indexOf(" ") + 1);

export default {
  id: "same-thought",
  name: "Same Thought",
  hint: () => "Great minds think alike. Do yours?",
  how: "A question shows, then pictures. Everyone picks one in secret: you score when you all pick the same.",
  button: "PICK",

  mount(io) {
    const performs = io.role === "cast";
    const seat = Math.max(0, io.seat);
    const grid = el("div", "same-thought-grid");
    const tally = live("line tally");
    io.panel.replaceChildren(grid, tally.node);
    let built = -1;
    let chosen = 0;
    let open = false;
    let options = [];
    let drawn = "";

    function build(q) {
      built = q;
      chosen = 0;
      drawn = "";
      const all = io.spec.rounds[q].options;
      const n = all.length;
      // Each device lays the pictures out in its own order, so nobody can say "the first one".
      const order = all.map((_, i) => (seat % 2 ? 2 * n - 1 - i + seat + q : i + seat + q) % n);
      options = order.map((id, slot) => {
        const button = el("button", "same-thought-opt");
        button.type = "button";
        const who = el("span", "same-thought-who");
        button.append(el("span", "same-thought-icon", all[id].split(" ")[0]), el("span", "same-thought-word", wordOf(all[id])), who);
        if (performs && !io.touch) button.append(el("kbd", "same-thought-key", String(slot + 1)));
        if (performs) button.addEventListener("click", () => { if (open) chosen = id + 1; });
        return { value: id + 1, button, who };
      });
      grid.dataset.count = String(n);
      grid.replaceChildren(...options.map((option) => option.button));
    }

    const onKey = (event) => {
      const option = options[Number(event.key) - 1];
      if (open && option) chosen = option.value;
    };
    if (performs) window.addEventListener("keydown", onKey);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const q = Math.min(shared.q, io.spec.rounds.length - 1);
        if (q !== built) build(q);
        const round = io.spec.rounds[q];
        const phase = hold ? 0 : shared.phase;
        const solo = cast.length === 1;
        open = performs && phase === 1;
        if (performs && !hold) io.signal("pick", open ? chosen : 0);
        const picked = phase === 1 ? chosen || mine?.slots.pick || 0 : mine?.slots.pick ?? 0;

        const key = `${phase}:${picked}:${shared.top}:${cast.map((member) => member.slots.pick).join()}`;
        if (key !== drawn) {
          drawn = key;
          grid.dataset.face = phase === 0 ? "down" : "up";
          for (const option of options) {
            const mineHere = picked === option.value;
            option.button.dataset.state = phase === 2 && shared.top === option.value ? "top" : mineHere ? (phase === 2 ? "miss" : "mine") : "";
            // At the reveal every picture shows who picked it.
            option.who.replaceChildren(...(phase === 2 ? cast.filter((member) => member.slots.pick === option.value) : []).map((member) => {
              const dot = el("i");
              dot.style.background = member.colour;
              return dot;
            }));
          }
        }
        tally.set(io.spec.rounds.length > 1 ? `Question ${q + 1} of ${io.spec.rounds.length}` : "");

        const length = [io.spec.think, io.spec.pick, io.spec.reveal][phase];
        lane(surface, layer, { label: LABEL[phase], colour: phase === 1 ? GOLD : INK });
        if (!hold && shared.left > 0) stretch(surface, layer, { from: 0, to: shared.left / length, colour: phase === 1 ? GOLD : INK, alpha: phase === 1 ? 1 : 0.6 });
        lamps(surface, layer, { cast, lit: (member) => (phase === 2 ? member.slots.same === 1 : phase === 1 && member.slots.pick > 0) });
        surface.text(layer, { x: 426, y: 244, value: round.text, size: 18, weight: 800, align: "center", baseline: "middle", colour: INK, outline: OUTLINE });

        const everyone = cast.length > 0 && cast.every((member) => member.slots.same === 1);
        const poses = Object.fromEntries(cast.map((member) => [member.seat,
          phase === 2 ? (member.slots.same ? { armL: 2.7, armR: 2.7, bob: Math.abs(Math.sin(time * 9)) * 8, mouth: 1 } : { armL: 0.05, armR: 0.05, bob: -2 })
            : phase === 1 && member.slots.pick ? { armR: 2.6, mouth: 0.4 } : { armR: 1.9, bob: Math.sin(time * 2 + member.place) * 1.5 }]));

        const aim = solo ? "Pick what most people would pick" : "Pick what you think the others pick";
        if (hold) return { say: "A question comes first: think of the answer", poses };
        if (phase === 0) {
          sign(surface, layer, { text: "THINK", colour: INK });
          return { say: "Think of an answer. The pictures come soon", poses };
        }
        if (phase === 1) {
          if (!performs) { sign(surface, layer, { text: "THEY PICK", colour: INK }); return { say: "They each pick a picture in secret", poses }; }
          sign(surface, layer, { text: picked ? "PICKED" : "PICK!", colour: picked ? PINE : GOLD, loud: !picked, time });
          return { say: picked ? "Picked. You can still change your mind" : io.touch ? `${aim}: tap it` : `${aim}: click it or press its number`, now: !picked, poses };
        }
        sign(surface, layer, { text: everyone ? "SAME THOUGHT!" : solo ? "NOT THIS ONE" : shared.most >= 2 ? `${shared.most} OF ${cast.length} THE SAME` : "ALL DIFFERENT", colour: everyone ? GOLD : INK });
        const usual = shared.top ? wordOf(round.options[shared.top - 1]) : "";
        return { say: everyone ? (solo ? "That is what most people say!" : "Everyone picked the same!") : solo ? `Most people say: ${usual}` : "Not everyone picked the same", poses };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
