// One Step Behind, browser half: the neighbour's move on the left tile, your late copy of it on the right one.
import { NAMES, locate } from "./rules.js";
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, GRUMPY, INK, OUTLINE, PINE, WARM } from "../../art/theme.js";
import { LANE, cursor, lane, laneX } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const BACK = "rgba(8, 12, 28, 0.72)";
const TILE = { y: 152, size: 112, them: 326, you: 526 };
const DIRS = [null, [-1, 0], [1, 0], [0, -1], [0, 1]];
const GLYPH = ["", "←", "→", "↑", "↓"];
const KEYS = { ArrowLeft: 1, KeyA: 1, ArrowRight: 2, KeyD: 2, ArrowUp: 3, KeyW: 3, ArrowDown: 4, KeyS: 4 };
const POSES = [{}, { armL: 1.6, armR: 0.25 }, { armL: 0.25, armR: 1.6 }, { armL: 2.9, armR: 2.9, bob: 4 }, { armL: 0.05, armR: 0.05, bob: -4 }];
// How long a key or a tapped arrow counts as the move, in seconds.
const HOLD = 0.45;
// How much more one half of the picture must move than the other.
const LEAN = 40;

function arrow(surface, layer, { x, y, move, size, colour, alpha = 1 }) {
  const [dx, dy] = DIRS[move];
  const neck = { x: x + dx * size * 0.1, y: y + dy * size * 0.1 };
  surface.trail(layer, { x: x - dx * size, y: y - dy * size }, neck, { colour, width: size * 0.36, alpha });
  surface.poly(layer, {
    points: [{ x: x + dx * size, y: y + dy * size }, { x: neck.x - dy * size * 0.7, y: neck.y + dx * size * 0.7 }, { x: neck.x + dy * size * 0.7, y: neck.y - dx * size * 0.7 }],
    colour, alpha,
  });
}

function tile(surface, layer, { x, label, colour }) {
  const box = { x: x - TILE.size / 2, y: TILE.y, w: TILE.size, h: TILE.size, radius: 16 };
  surface.box(layer, { ...box, colour: BACK });
  surface.box(layer, { ...box, colour, stroke: 3, alpha: 0.85 });
  surface.text(layer, { x, y: TILE.y - 5, value: label, size: 14, weight: 800, align: "center", baseline: "bottom", colour, outline: OUTLINE });
}

export default {
  id: "one-step-behind",
  name: "One Step Behind",
  hint: () => "Follow my lead. A step behind, mind.",
  how: "The neighbour shows a move on every beat. You make the same move one beat later: wave to that side, or use the arrow keys.",
  button: "COPY",

  mount(io) {
    const spec = io.spec;
    const total = spec.moves.length;
    const performs = io.role === "cast";
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    let picked = 0;
    let fresh = false;
    let until = 0;
    let preview = null;
    const pick = (move) => { picked = move; fresh = true; };
    const onKey = (event) => { if (KEYS[event.code]) pick(KEYS[event.code]); };
    if (performs) {
      io.sensors.open("motion");
      window.addEventListener("keydown", onKey);
      if (io.touch) {
        const pads = el("div", "one-step-behind-pads");
        [1, 3, 4, 2].forEach((move) => {
          const pad = el("button", "one-step-behind-pad", GLYPH[move]);
          pad.type = "button";
          pad.setAttribute("aria-label", NAMES[move]);
          pad.addEventListener("pointerdown", (event) => { event.preventDefault(); pick(move); });
          pads.append(pad);
        });
        io.panel.append(pads);
      }
    }

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const ready = performs && io.sensors.status("motion") === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        if (ready && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        const blind = got.picture === "none" || got.picture === "dark" || got.picture === "gone";
        const across = (got.left ?? 0) - (got.right ?? 0);
        const along = (got.top ?? 0) - (got.bottom ?? 0);
        const seen = Math.max(Math.abs(across), Math.abs(along)) < LEAN ? 0 : Math.abs(across) >= Math.abs(along) ? (across > 0 ? 1 : 2) : along > 0 ? 3 : 4;
        if (fresh) { fresh = false; until = time + HOLD; }
        const sent = time < until ? picked : seen;
        if (performs && !hold) io.signal("zone", sent);

        const keys = io.touch ? "tap the arrows below" : "press the arrow keys";
        state.set(!performs ? ""
          : ready && !blind ? `Your camera is on: wave on that side of the picture, or ${keys}. Only the direction leaves this device.`
            : performs && io.sensors.status("motion") === "opening" ? `Allow the camera when the browser asks, or ${keys}.`
              : `Your camera shows nothing: ${keys} to make a move.`);
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${total}`));

        const { beat, into } = hold ? { beat: -1, into: 0 } : locate(spec, shared.cursor);
        const shown = mine ?? cast[0];
        const mask = shown ? shown.slots.lo | (shown.slots.hi << 8) : 0;
        const doing = sent || shown?.slots.zone || 0;

        lane(surface, layer, { label: "MOVES", colour: INK });
        const y = LANE.y + LANE.h / 2;
        for (let b = 1; b <= total; b++) {
          const x = laneX((spec.lead + (b + 0.5) * spec.beat) / spec.total);
          if (mask & (1 << (b - 1))) surface.disc(layer, { x, y, r: 7, colour: GOLD, glow: { colour: GOLD, blur: 10 } });
          else surface.disc(layer, { x, y, r: 5, colour: beat > b ? GRUMPY : INK, stroke: 2, alpha: beat > b ? 0.45 : 0.9 });
        }
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / spec.total });

        const middle = TILE.y + TILE.size / 2;
        const theirs = spec.moves[beat];
        const want = spec.moves[beat - 1];
        const ghost = Boolean(want) && beat <= spec.ghost;
        tile(surface, layer, { x: TILE.them, label: "NEIGHBOUR SHOWS", colour: WARM });
        tile(surface, layer, { x: TILE.you, label: mine ? "YOU DO" : "THEY DO", colour: GOLD });
        if (theirs) arrow(surface, layer, { x: TILE.them, y: middle, move: theirs, size: 30 + Math.max(0, 6 - into), colour: WARM });
        else surface.text(layer, { x: TILE.them, y: middle, value: beat < 0 ? "WATCH" : "DONE", size: 20, weight: 800, align: "center", baseline: "middle", colour: WARM, outline: OUTLINE });
        arrow(surface, layer, { x: 426, y: middle - 8, move: 2, size: 14, colour: INK, alpha: 0.7 });
        surface.text(layer, { x: 426, y: middle + 12, value: "one beat", size: 11, weight: 700, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
        surface.text(layer, { x: 426, y: middle + 25, value: "later", size: 11, weight: 700, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
        if (ghost) arrow(surface, layer, { x: TILE.you, y: middle, move: want, size: 30, colour: INK, alpha: 0.3 });
        if (doing) arrow(surface, layer, { x: TILE.you, y: middle, move: doing, size: 30, colour: ghost && doing === want ? PINE : GOLD });
        else if (!ghost) surface.text(layer, { x: TILE.you, y: middle, value: want ? "?" : beat > total ? "DONE" : "WAIT", size: want ? 56 : 20, weight: 900, align: "center", baseline: "middle", colour: GOLD, outline: OUTLINE });

        // What each performer does is seen on their caroller.
        const poses = {};
        for (const member of cast) poses[member.seat] = POSES[member === mine ? doing : member.slots.zone] ?? {};
        if (hold) return { say: "Copy each move of the neighbour, one beat late", poses };
        if (beat < 0) return { say: "Get ready: the neighbour moves first", poses };
        if (beat === 0) return { say: `Remember ${NAMES[theirs]}: it is your move on the next beat`, poses };
        if (!want) return { say: "That was the last move", poses };
        if (!mine) return { say: "They copy the neighbour, one move late", poses };
        return { say: ghost ? `Now do ${NAMES[want]}` : "Now do the move from one beat ago", now: into < 12, poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
        preview?.remove();
      },
    };
  },
};
