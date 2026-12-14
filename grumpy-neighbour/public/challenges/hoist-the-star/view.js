// Hoist the Star, browser half: the tree's numbered branches, the star on its two ropes, the arrow pads in the panel.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE, WARM } from "../../art/theme.js";
import { lane, mark, sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const AREA = { x: 220, y: 222, w: 360, h: 192 };
const KEYS = { ArrowLeft: ["dx", 1], KeyA: ["dx", 1], ArrowRight: ["dx", 2], KeyD: ["dx", 2], ArrowUp: ["dy", 2], KeyW: ["dy", 2], ArrowDown: ["dy", 1], KeyS: ["dy", 1] };
const PADS = [["dx", 1, "◀"], ["dx", 2, "▶"], ["dy", 2, "▲"], ["dy", 1, "▼"]];

export default {
  id: "hoist-the-star",
  name: "Hoist the Star",
  hint: () => "Two ropes, two pullers. Do try to agree on where the star goes.",
  how: "One caroller pulls the star left and right, the other up and down. Bring it to the branches in order, 1, 2, 3.",
  button: "PULL",

  mount(io) {
    const performs = io.role === "cast";
    const held = { dx: new Set(), dy: new Set() };
    const tally = live("line tally");
    const pad = el("div", "hoist-pad");
    const buttons = PADS.map(([axis, code, glyph]) => {
      const button = el("button", "hoist-key", glyph);
      button.type = "button";
      const off = () => held[axis].delete(code);
      button.addEventListener("pointerdown", (event) => { event.preventDefault(); held[axis].add(code); });
      for (const name of ["pointerup", "pointerleave", "pointercancel"]) button.addEventListener(name, off);
      pad.append(button);
      return { axis, button };
    });
    io.panel.replaceChildren(tally.node, ...(performs && io.touch ? [pad] : []));

    const onKey = (event) => {
      const key = KEYS[event.code];
      if (!key || !performs) return;
      event.preventDefault();
      held[key[0]][event.type === "keydown" ? "add" : "delete"](key[1]);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);

    let swap = 0;
    let flash = 0;
    const board = (x, y) => ({ x: AREA.x + x, y: AREA.y + AREA.h - y });

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const n = Math.max(1, cast.length);
        const owner = { x: (shared.swap ? 1 : 0) % n, y: (shared.swap ? 0 : 1) % n };
        const place = mine?.place ?? -1;
        const ownsX = place === owner.x;
        const ownsY = place === owner.y;
        if (shared.swap !== swap) { swap = shared.swap; flash = 1.5; }
        flash = Math.max(0, flash - dt);
        const total = io.spec.branches.length;
        tally.set(`Branches ${shared.reached}/${total}`);
        buttons.forEach(({ axis, button }) => { button.disabled = !(axis === "dx" ? ownsX : ownsY); });

        if (performs && !hold) {
          const pick = (axis) => [...held[axis]].pop() ?? 0;
          io.signal("dx", ownsX ? pick("dx") : 0);
          io.signal("dy", ownsY ? pick("dy") : 0);
        }

        lane(surface, layer, { label: "TREE", colour: GOLD });
        io.spec.branches.forEach((_, i) => mark(surface, layer, { at: (i + 0.5) / total, state: i < shared.reached ? "done" : "todo", time }));

        surface.box(layer, { ...AREA, radius: 14, colour: "rgba(8, 12, 28, 0.55)" });
        surface.box(layer, { ...AREA, radius: 14, colour: INK, stroke: 2, alpha: 0.5 });
        const star = board(shared.sx, shared.sy);
        surface.trail(layer, { x: AREA.x + 14, y: AREA.y + 10 }, star, { colour: WARM, width: 2 });
        surface.trail(layer, { x: AREA.x + AREA.w - 14, y: AREA.y + 10 }, star, { colour: WARM, width: 2 });
        io.spec.branches.forEach((branch, i) => {
          const at = board(branch.x, branch.y);
          const done = i < shared.reached;
          if (i === shared.reached) {
            const r = io.spec.reach;
            surface.box(layer, { x: at.x - r, y: at.y - r, w: r * 2, h: r * 2, radius: 12, colour: GOLD, stroke: 3, alpha: 0.55 + Math.sin(time * 8) * 0.25 });
          }
          surface.disc(layer, { x: at.x, y: at.y, r: 13, colour: done ? PINE : "rgba(8, 12, 28, 0.85)", stroke: done ? 0 : 3 });
          surface.text(layer, { x: at.x, y: at.y, value: String(i + 1), size: 17, weight: 900, align: "center", baseline: "middle", colour: done ? INK : GOLD, outline: OUTLINE });
        });
        surface.disc(layer, { x: star.x, y: star.y, r: 15, colour: GOLD, glow: { colour: GOLD, blur: 16 } });
        surface.text(layer, { x: star.x, y: star.y + 1, value: "★", size: 22, weight: 900, align: "center", baseline: "middle", colour: "#7a4b00" });

        const poses = {};
        cast.forEach((member) => {
          const pull = member.slots.pull;
          poses[member.seat] = { armL: pull === 1 ? 2.6 : 0.4, armR: pull === 2 ? 2.6 : 0.4, mouth: pull ? 0.5 : 0 };
        });

        if (done(shared, total)) { sign(surface, layer, { text: "HOISTED!", colour: GOLD }); return { say: "The star is up the tree", poses }; }
        if (flash > 0 && !hold) sign(surface, layer, { text: "SWAP ROPES!", colour: WARM, loud: true, time });
        else sign(surface, layer, { text: `BRANCH ${shared.reached + 1}`, colour: GOLD });
        if (!performs) return { say: "They are hoisting the star", poses };
        const rope = n === 1 ? "both ropes" : ownsX && ownsY ? "both ropes" : ownsX ? "the left and right rope" : ownsY ? "the up and down rope" : "";
        const keys = io.touch ? (n === 1 ? "Arrow buttons" : ownsX ? "Left and right buttons" : "Up and down buttons") : n === 1 ? "Arrow keys" : ownsX ? "Left and right keys" : "Up and down keys";
        const say = hold ? `Pull ${rope}: ${keys}` : `Branch ${shared.reached + 1}: ${keys}`;
        return { say, now: !hold && flash > 0, poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("keyup", onKey);
      },
    };
  },
};

const done = (shared, total) => shared.reached >= total;
