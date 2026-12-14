// Delivery Route, browser half: the houses are tappable in the panel, the directions are the big word on the board.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, PINE, WARM } from "../../art/theme.js";
import { lane, mark, sign, stretch } from "../../kit/widgets.js";
import { DIRS } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));
const MISS = "#ff8a5c";
const ARROWS = ["▶", "▼", "◀", "▲"];
const HOUSE = "⌂";

export default {
  id: "delivery-route",
  name: "Delivery Route",
  hint: () => "Two right, one up, then left. Or was it? You find the house.",
  how: "Directions show one by one, starting at the gold house. Follow them in your head, then tap the house where the route ends.",
  button: "READY",

  mount(io) {
    const { spec } = io;
    const performs = io.role === "cast";
    const local = { house: 0, taps: 0, open: false };
    const grid = el("div", "delivery-route-grid");
    grid.style.setProperty("--cols", String(spec.cols));
    const cells = Array.from({ length: spec.cols * spec.rows }, (_, cell) => {
      const button = el("button", "delivery-route-house", HOUSE);
      button.type = "button";
      button.addEventListener("click", () => {
        if (!local.open) return;
        local.house = cell + 1;
        local.taps = (local.taps % 250) + 1;
      });
      grid.append(button);
      return button;
    });
    const tally = live("line tally");
    io.panel.replaceChildren(grid, tally.node);
    const far = (a, b) => Math.abs((a % spec.cols) - (b % spec.cols)) + Math.abs(Math.floor(a / spec.cols) - Math.floor(b / spec.cols));
    let drawn = "";

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const index = Math.min(shared.route, spec.routes.length - 1);
        const route = spec.routes[index];
        const phase = hold ? 0 : shared.phase;
        const who = mine ?? cast[0];
        const pick = hold ? 0 : who?.slots.pick ?? 0;
        const shown = phase >= 2 && (pick > 0 || phase === 3);
        local.open = performs && !hold && phase === 2 && !pick;
        if (performs && !hold) { io.signal("house", local.house); io.signal("taps", local.taps); }
        tally.set(count(cast, mine, (member) => `${Math.floor(member.slots.points / 10)}/${spec.routes.length}`));

        const key = `${index}:${shown}:${pick}:${local.open}`;
        if (key !== drawn) {
          drawn = key;
          grid.dataset.open = local.open ? "1" : "0";
          cells.forEach((button, cell) => {
            const state = shown && cell === route.end ? "end" : shown && cell === pick - 1 ? "miss" : cell === route.start ? "start" : "";
            button.dataset.state = state;
            button.textContent = state === "end" && pick - 1 === cell ? "✓" : state === "miss" ? "✗" : state === "start" && route.face >= 0 ? ARROWS[route.face] : HOUSE;
          });
        }

        const asking = phase === 2 && !pick;
        lane(surface, layer, { label: asking ? "TAP" : "ROUTE", colour: asking ? GOLD : INK });
        if (asking) stretch(surface, layer, { from: 0, to: shared.left / spec.ask, colour: GOLD });
        else route.steps.forEach((_, i) => mark(surface, layer, { at: (i + 0.5) / spec.steps, state: phase === 0 || i > shared.step ? "wait" : i === shared.step && phase === 1 ? "done" : "shown", colour: WARM }));

        if (hold) {
          sign(surface, layer, { text: "START", colour: GOLD });
          return { say: "Find the gold house: the route starts there" };
        }
        if (phase === 0) {
          sign(surface, layer, { text: `ROUTE ${index + 1}`, colour: GOLD });
          return { say: route.face >= 0 ? "Start at the gold house, facing its arrow" : "Find the gold house: the route starts there" };
        }
        if (phase === 1) {
          const step = route.steps[Math.min(shared.step, spec.steps - 1)];
          // A short blink between two directions, so two alike are seen as two.
          const since = (spec.steps - shared.step) * spec.show - shared.left;
          if (since >= 3) sign(surface, layer, { text: step.text, colour: INK, loud: spec.level < 3, time });
          const point = spec.level < 3 ? { armR: DIRS[step.d].dx > 0 || DIRS[step.d].dy < 0 ? (DIRS[step.d].dy < 0 ? 3 : 1.6) : 0.1, armL: DIRS[step.d].dx < 0 || DIRS[step.d].dy < 0 ? (DIRS[step.d].dy < 0 ? 3 : 1.6) : 0.1 } : { bob: since < 6 ? 4 : 0 };
          return { say: "Follow the route in your head", poses: Object.fromEntries(cast.map((member) => [member.seat, point])) };
        }
        if (asking) {
          sign(surface, layer, { text: mine ? "WHERE?" : "THEIR TURN", colour: GOLD, loud: Boolean(mine), time });
          return { say: mine ? "Tap the house where the route ends" : "They tap the house where the route ends", now: Boolean(mine) };
        }
        const off = pick ? far(pick - 1, route.end) : -1;
        sign(surface, layer, { text: off === 0 ? "DELIVERED!" : off === 1 ? "NEXT DOOR" : off > 1 ? "WRONG HOUSE" : "TOO LATE", colour: off === 0 ? PINE : off === 1 ? WARM : MISS });
        return { say: off === 0 ? "Right house!" : "The green house was the right one", poses: off === 0 ? Object.fromEntries(cast.map((member) => [member.seat, { armR: 2.6, armL: 2.6, mouth: 0.8 }])) : undefined };
      },
      unmount() { grid.remove(); tally.node.remove(); },
    };
  },
};
