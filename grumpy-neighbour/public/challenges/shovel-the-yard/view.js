// Shovel the Yard, browser half: the yard as a grid of snow, ice and trees, steered by arrow keys or a pad.
import { el, live, sheet } from "../../kit/panel.js";
import { DARK, FIR, GOLD, SNOW, SNOW_DEEP } from "../../art/theme.js";
import { lane, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const KEYS = { ArrowUp: 1, ArrowRight: 2, ArrowDown: 3, ArrowLeft: 4, w: 1, d: 2, s: 3, a: 4 };
const PAD = [["↑", 1], ["←", 4], ["↓", 3], ["→", 2]];
const CELL = 40;
const TOP = 150;
const ICE = "#6fa8e8";

export default {
  id: "shovel-the-yard",
  name: "Shovel the Yard",
  hint: () => "Every last square of my yard, shovelled once, and no footprints.",
  how: "Steer the shovel with the arrow keys. Cleared squares turn to ice and cannot be crossed again. Stuck? Start over.",
  button: "START OVER",

  mount(io) {
    const spec = io.spec;
    const performs = io.role === "cast";
    const tally = live("line tally");
    const queue = [];
    const last = new Map();
    let dir = 0;
    let count = 0;
    let wait = 0;
    const push = (d) => { if (queue.length < 3) queue.push(d); };
    const onKey = (event) => {
      const d = KEYS[event.key] ?? KEYS[event.key.toLowerCase?.()];
      if (!d) return;
      event.preventDefault();
      push(d);
    };
    const nodes = [tally.node];
    if (performs) {
      window.addEventListener("keydown", onKey);
      if (io.touch) {
        const pad = el("div", "shovel-pad");
        for (const [label, d] of PAD) {
          const button = el("button", "shovel-key", label);
          button.type = "button";
          button.addEventListener("pointerdown", (event) => { event.preventDefault(); push(d); });
          pad.append(button);
        }
        nodes.push(pad);
      }
    }
    io.panel.replaceChildren(...nodes);

    const left = 672 - spec.w * CELL;
    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        if (performs && !hold) {
          wait -= dt;
          if (queue.length && wait <= 0) { dir = queue.shift(); count = (count % 255) + 1; wait = 0.22; }
          io.signal("dir", dir);
          io.signal("n", count);
        }
        const member = mine ?? cast[0];
        const at = member?.slots.at ?? spec.gate;
        let cleared = 0;
        lane(surface, layer, { label: "YARD", colour: GOLD });
        for (let cell = 0; cell < spec.w * spec.h; cell++) {
          const x = left + (cell % spec.w) * CELL;
          const y = TOP + Math.floor(cell / spec.w) * CELL;
          const done = cell < 16 ? (shared.lo >> cell) & 1 : (shared.hi >> (cell - 16)) & 1;
          cleared += done;
          const kind = spec.kinds[cell];
          surface.box(layer, { x: x + 1, y: y + 1, w: CELL - 2, h: CELL - 2, radius: 6, colour: kind ? SNOW_DEEP : done ? ICE : SNOW });
          if (kind === 1) surface.disc(layer, { x: x + CELL / 2, y: y + CELL / 2, r: 12, colour: FIR });
          if (kind === 2) surface.ellipse(layer, { x: x + CELL / 2, y: y + CELL / 2, rx: 14, ry: 9, colour: "#2d5f9a" });
          if (cell === spec.gate && !done) surface.text(layer, { x: x + CELL / 2, y: y + CELL / 2, value: "GATE", size: 10, weight: 800, align: "center", baseline: "middle", colour: DARK });
          if (cell === at) surface.disc(layer, { x: x + CELL / 2, y: y + CELL / 2, r: 10, colour: GOLD, stroke: 3, alpha: 1 });
        }
        if (cleared > 0) stretch(surface, layer, { from: 0, to: cleared / spec.total, colour: ICE });
        tally.set(`${Math.min(cleared, spec.total)}/${spec.total} squares${cleared >= spec.total ? " · clean!" : ""}`);
        const poses = {};
        for (const each of cast) {
          const seen = last.get(each.seat);
          if (!seen || seen.count !== each.slots.count) last.set(each.seat, { count: each.slots.count, time });
          const busy = time - last.get(each.seat).time < 0.4;
          poses[each.seat] = busy ? { armL: 1.2 + Math.sin(time * 14) * 0.6, armR: 1.2 - Math.sin(time * 14) * 0.6, bob: 4, walk: true } : { armL: 0.3, armR: 0.3 };
        }
        if (hold) return { say: "Walk over every snowy square once", poses };
        if (!performs) return { say: "They shovel the yard", poses };
        return { say: io.touch ? "Tap the arrow pad: clear every square" : "Steer with the arrows: clear every square", poses };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
