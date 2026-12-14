// Round Snowball, browser half: a pad in the panel takes the stroke, the board shows it and lays the true circle over it.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { cursor, lane, mark, sign } from "../../kit/widgets.js";
import { fit } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const SQUARE = { x: 490, y: 222, size: 140 };
const PIX = 200;
const SCALE = SQUARE.size / 255;
const LINE = "#9fd8ff";
const to = (x, y) => ({ x: SQUARE.x + x * SCALE, y: SQUARE.y + y * SCALE });

export default {
  id: "round-snowball",
  name: "Round Snowball",
  hint: () => "His snowman has been lumpy for years, and he knows it.",
  how: "Draw one snowball on the pad in a single stroke: a circle, as round as you can, back to where you began.",
  button: "DRAW",

  mount(io) {
    const performs = io.role === "cast";
    const pad = el("div", "roundsnow-pad");
    const ink = document.createElement("canvas");
    ink.width = PIX;
    ink.height = PIX;
    ink.className = "roundsnow-ink";
    pad.append(ink);
    const pen2d = ink.getContext("2d");
    const px = (v) => (v / 255) * PIX;
    const note = live("line tally");
    io.panel.replaceChildren(...(performs ? [pad] : []), note.node);
    let pen = false;
    let at = [0, 0];
    let points = [];
    let found = null;
    let slot = -1;

    const place = (event) => {
      const rect = pad.getBoundingClientRect();
      at = [Math.round(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * 255), Math.round(Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) * 255)];
    };
    const lift = () => {
      if (!pen) return;
      pen = false;
      found = fit(points, io.spec.level);
    };
    pad.addEventListener("pointerdown", (event) => {
      pad.setPointerCapture?.(event.pointerId);
      place(event);
      pen = true;
      points = [];
      found = null;
    });
    pad.addEventListener("pointermove", (event) => { if (pen) place(event); });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) pad.addEventListener(name, lift);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const shown = mine ?? cast[0];
        if (shared.slot !== slot) { slot = shared.slot; if (!pen) { points = []; found = null; } }
        const live_ = performs && !hold;
        if (live_) {
          io.signal("x", at[0]);
          io.signal("y", at[1]);
          io.signal("pen", pen ? 200 : 0);
          if (pen) points.push([...at]);
        } else if (pen) lift();

        const count = io.spec.slots.length;
        const waiting = hold || shared.at >= io.spec.len || shared.slot >= count;
        const finished = !hold && shared.slot >= count - 1 && shown?.slots.done >= count;
        note.set(shown ? `Snowballs ${Math.min(shown.slots.done, count)}/${count} · last ${Math.round((shown.slots.last / 255) * 100)}%` : "");

        lane(surface, layer, { label: "SNOW", colour: GOLD });
        for (let i = 0; i < count; i++) {
          mark(surface, layer, { at: (i + 0.5) / count, state: (shown?.slots.done ?? 0) > i ? "done" : "todo", time });
        }
        cursor(surface, layer, { at: hold ? 0 : Math.min(1, (shared.slot + Math.min(1, shared.at / (io.spec.len + 12))) / count), colour: GOLD });

        surface.box(layer, { x: SQUARE.x, y: SQUARE.y, w: SQUARE.size, h: SQUARE.size, radius: 16, colour: "rgba(8, 12, 28, 0.72)" });
        surface.box(layer, { x: SQUARE.x, y: SQUARE.y, w: SQUARE.size, h: SQUARE.size, radius: 16, colour: INK, stroke: 2, alpha: 0.6 });
        const hidden = io.spec.hidden && pen;
        if (!hidden) {
          for (let i = 1; i < points.length; i++) surface.trail(layer, to(...points[i - 1]), to(...points[i]), { colour: LINE, width: 4 });
        }
        const done = shown?.slots.done ?? 0;
        const circle = found && found.r > 0 ? found : done > 0 && done === shared.slot + 1 && shown.slots.r > 0 ? { cx: shown.slots.cx, cy: shown.slots.cy, r: shown.slots.r } : null;
        if (circle && !pen) {
          const centre = to(circle.cx, circle.cy);
          surface.disc(layer, { x: centre.x, y: centre.y, r: circle.r * SCALE, colour: GOLD, stroke: 3, alpha: 0.9 });
        }

        if (performs && pen2d) {
          pen2d.clearRect(0, 0, PIX, PIX);
          pen2d.lineWidth = 4;
          pen2d.lineJoin = "round";
          if (!hidden && points.length > 1) {
            pen2d.strokeStyle = LINE;
            pen2d.beginPath();
            points.forEach((p, i) => (i ? pen2d.lineTo(px(p[0]), px(p[1])) : pen2d.moveTo(px(p[0]), px(p[1]))));
            pen2d.stroke();
          }
          if (circle && !pen) {
            pen2d.strokeStyle = GOLD;
            pen2d.beginPath();
            pen2d.arc(px(circle.cx), px(circle.cy), px(circle.r), 0, Math.PI * 2);
            pen2d.stroke();
          }
        }

        const poses = {};
        for (const member of cast) poses[member.seat] = { armR: pen && member === mine ? -1.2 + Math.sin(time * 9) * 0.5 : -0.2, armL: 0.3, bob: pen && member === mine ? 0.6 : 0 };

        if (hold) return { say: "Draw one round snowball on the pad", poses };
        if (finished) { sign(surface, layer, { text: "DONE!", colour: GOLD }); return { say: "The snowballs are drawn", poses }; }
        if (waiting) { sign(surface, layer, { text: "NEXT…", colour: INK }); return { say: "Get ready for the next snowball", poses }; }
        sign(surface, layer, { text: mine ? "DRAW!" : "DRAWING…", colour: GOLD, loud: Boolean(mine) && !pen && !found, time });
        return { say: io.spec.hidden ? "Draw a circle: your line shows when you lift" : "Draw one round circle, back to where you began", now: Boolean(mine) && !pen && !found, poses };
      },
      unmount() { pad.remove(); },
    };
  },
};
