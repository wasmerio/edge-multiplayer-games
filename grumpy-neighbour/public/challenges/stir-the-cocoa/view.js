// Stir the Cocoa, browser half: a pot with a dot to follow round it, and the same dot on the caroller's own picture.
import { TAU } from "./rules.js";
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, PINE } from "../../art/theme.js";
import { cursor, lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const POT = { x: 606, y: 214, r: 44 };
const COCOA = "#7a4a2b";
const BACK = "rgba(8, 12, 28, 0.72)";
const WAY = { 1: "CLOCKWISE", [-1]: "ANTICLOCKWISE" };
const clamp = (value) => Math.max(-1, Math.min(1, value));
const place = (node, x, y) => { node.style.left = `${50 + x * 32}%`; node.style.top = `${50 + y * 32}%`; };

function pot(surface, layer, { guide, dir, spoon, colour }) {
  const at = (angle, r) => ({ x: POT.x + Math.cos(angle) * r, y: POT.y + Math.sin(angle) * r });
  surface.disc(layer, { x: POT.x, y: POT.y, r: POT.r + 8, colour: BACK });
  surface.disc(layer, { x: POT.x, y: POT.y, r: POT.r, colour: COCOA });
  surface.disc(layer, { x: POT.x, y: POT.y, r: POT.r, colour: INK, stroke: 3, alpha: 0.8 });
  const tail = guide - dir * 1.5;
  surface.arc(layer, { x: POT.x, y: POT.y, r: POT.r * 0.68, from: Math.min(tail, guide), to: Math.max(tail, guide), colour: dir > 0 ? GOLD : PINE, width: 5 });
  surface.disc(layer, { ...at(guide, POT.r * 0.68), r: 8, colour: dir > 0 ? GOLD : PINE, glow: { colour: GOLD, blur: 10 } });
  surface.trail(layer, at(spoon, -6), at(spoon, POT.r * 0.68), { colour, width: 5 });
  surface.disc(layer, { ...at(spoon, POT.r * 0.68), r: 6, colour });
  surface.text(layer, { x: POT.x, y: POT.y + POT.r + 14, value: WAY[dir], size: 12, weight: 800, align: "center", baseline: "top", colour: dir > 0 ? GOLD : PINE, outline: { colour: BACK, width: 4 } });
}

export default {
  id: "stir-the-cocoa",
  name: "Stir the Cocoa",
  hint: () => "Stir it properly or it catches on the bottom.",
  how: "Circle your hand round the pot, the way the dot goes. When the count is reached, stir the other way.",
  button: "STIR",

  mount(io) {
    const { parts, asked, pace } = io.spec;
    const performs = io.role === "cast";
    const state = live("line sensor");
    const tally = live("line tally");
    const pad = el("div", "stir-the-cocoa-pad");
    const dot = el("div", "stir-the-cocoa-dot");
    const you = el("div", "stir-the-cocoa-you");
    pad.append(el("div", "stir-the-cocoa-ring"), dot, you);
    io.panel.replaceChildren(...(performs ? [pad] : []), state.node, tally.node);
    if (performs) io.sensors.open("motion");
    let preview = null;
    let guide = (io.spec.begin / 16) * TAU;
    const seen = { x: 0, y: 0 };
    const pointer = { x: 0, y: 0, fresh: 0 };
    const onMove = (event) => {
      const box = pad.getBoundingClientRect();
      Object.assign(pointer, { x: ((event.clientX - box.left) / box.width) * 2 - 1, y: ((event.clientY - box.top) / box.height) * 2 - 1, fresh: 0.4 });
    };
    pad.addEventListener("pointermove", onMove);
    const turnsOf = (member) => (member.slots.seg >= parts.length ? asked
      : parts.slice(0, member.slots.seg).reduce((sum, part) => sum + part.turns, 0) + Math.min(parts[member.slots.seg].turns, member.slots.part / 16));

    return {
      frame({ cast, mine, surface, layer, time, dt, hold }) {
        const shown = mine ?? cast[0];
        const seg = shown?.slots.seg ?? 0;
        const finished = seg >= parts.length;
        const part = parts[Math.min(seg, parts.length - 1)];
        if (!finished) guide += (part.dir * dt * TAU * 30) / pace;

        const ready = performs && io.sensors.status("motion") === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        if (ready && !preview && (preview = io.sensors.element("motion"))) pad.prepend(preview);
        // The centre of the cells that move, as the caroller sees them in the mirrored picture.
        let sum = 0; let cx = 0; let cy = 0; let amt = 0;
        (got.zones ?? []).forEach((value, i) => {
          if (value < 24) return;
          sum += value; cx += value * ((i % 4) + 0.5) / 4; cy += value * (Math.floor(i / 4) + 0.5) / 3; amt = Math.max(amt, value);
        });
        pointer.fresh = Math.max(0, pointer.fresh - dt);
        const target = pointer.fresh > 0 ? pointer : sum > 0 ? { x: (cx / sum) * 2 - 1, y: (cy / sum) * 2 - 1 } : null;
        if (target) { const ease = Math.min(1, dt * 14); seen.x += (target.x - seen.x) * ease; seen.y += (target.y - seen.y) * ease; }
        if (performs && !hold) {
          io.signal("x", 128 + clamp(seen.x * 1.5) * 120);
          io.signal("y", 128 + clamp(seen.y * 1.5) * 120);
          io.signal("amt", pointer.fresh > 0 ? 200 : target ? amt : 0);
        }
        if (performs) {
          place(dot, Math.cos(guide), Math.sin(guide));
          place(you, seen.x * 1.56, seen.y * 1.56);
          you.hidden = !target;
          const sees = ready && got.picture !== "none" && got.picture !== "dark" && got.picture !== "gone";
          state.set(sees ? "Your camera is on. Circle your hand round the ring, after the gold dot. Nothing leaves this device but where you move."
            : `Your camera shows no picture: draw circles round the ring with your ${io.touch ? "finger" : "mouse"} instead.`);
        }
        tally.set(count(cast, mine, (member) => `${Math.floor(turnsOf(member))}/${asked} turns`));

        lane(surface, layer, { label: "STIR", colour: part.dir > 0 ? GOLD : PINE });
        const progress = shown ? turnsOf(shown) : 0;
        let from = 0;
        for (const each of parts) {
          const colour = each.dir > 0 ? GOLD : PINE;
          stretch(surface, layer, { from: from / asked, to: (from + each.turns) / asked, colour, alpha: 0.3 });
          if (progress > from + 0.05) stretch(surface, layer, { from: from / asked, to: Math.min(from + each.turns, progress) / asked, colour });
          from += each.turns;
        }
        cursor(surface, layer, { at: progress / asked });
        const spoon = ((shown?.slots.angle ?? 0) / 255) * TAU;
        pot(surface, layer, { guide, dir: part.dir, spoon, colour: shown?.colour ?? INK });
        const poses = {};
        for (const member of cast) {
          const angle = (member.slots.angle / 255) * TAU;
          poses[member.seat] = { armR: 1.7 - Math.sin(angle) * 0.9, armL: 0.4, bob: Math.cos(angle) * 3 };
        }

        const way = WAY[part.dir].toLowerCase();
        if (hold) return { say: `Circle your hand round the pot, ${way}, after the dot`, poses };
        if (finished) {
          sign(surface, layer, { text: "STIRRED!", colour: GOLD });
          return { say: "The cocoa is stirred", poses };
        }
        const wrong = shown?.slots.way === 2;
        const turned = Math.floor((shown?.slots.part ?? 0) / 16);
        sign(surface, layer, { text: wrong ? "OTHER WAY!" : `${turned} / ${part.turns}`, colour: part.dir > 0 ? GOLD : PINE, loud: !wrong && shown?.slots.way === 1, time });
        if (!mine) return { say: `They stir the cocoa ${way}`, poses };
        const left = part.turns - turned;
        return { say: wrong ? `Other way! Stir ${way}` : `Stir ${way}: ${left} more ${left === 1 ? "turn" : "turns"}`, now: shown.slots.way !== 1, poses };
      },
      unmount() {
        pad.removeEventListener("pointermove", onMove);
        preview?.remove();
      },
    };
  },
};
