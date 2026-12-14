// Ice the Biscuit, browser half: the biscuit in the panel takes the pointer, the lane shows how far the icing is.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));
const SIZE = 320;
const UNIT = SIZE / 255;
const ICING = "#fffaf0";
const TAU = Math.PI * 2;

export default {
  id: "ice-the-biscuit",
  name: "Ice the Biscuit",
  hint: () => "Ice my biscuits neatly. I can't abide a wobbly line.",
  how: "Follow the dots on the biscuit with your finger or the mouse, from the gold dot to the end. Stay on the line.",
  button: "ICE",

  mount(io) {
    const board = el("canvas", "ice-the-biscuit-board");
    board.width = SIZE;
    board.height = SIZE;
    const tally = live("line tally");
    io.panel.replaceChildren(board, tally.node);
    const pen = board.getContext("2d");
    const performs = io.role === "cast";
    const { dots, corners, width, level } = io.spec;
    const local = { x: 0, y: 0, pipe: false };
    const move = (event) => {
      const box = board.getBoundingClientRect();
      local.x = Math.max(0, Math.min(255, ((event.clientX - box.left) / box.width) * 255));
      local.y = Math.max(0, Math.min(255, ((event.clientY - box.top) / box.height) * 255));
      local.pipe = true;
      event.preventDefault();
    };
    // A finger pipes while it touches, a mouse while it is over the biscuit.
    const lift = (event) => { if (event.type === "pointerleave" || event.pointerType !== "mouse") local.pipe = false; };
    if (performs) {
      board.dataset.mine = "1";
      for (const name of ["pointerdown", "pointermove"]) board.addEventListener(name, move);
      for (const name of ["pointerup", "pointercancel", "pointerleave"]) board.addEventListener(name, lift);
    }
    const path = (points) => { pen.beginPath(); points.forEach(([x, y], i) => (i ? pen.lineTo(x * UNIT, y * UNIT) : pen.moveTo(x * UNIT, y * UNIT))); };

    function paint(iced, tip, time) {
      pen.clearRect(0, 0, SIZE, SIZE);
      pen.lineCap = "round";
      pen.lineJoin = "round";
      pen.fillStyle = "#8f5527";
      pen.beginPath(); pen.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 4, 0, TAU); pen.fill();
      pen.fillStyle = "#b9773f";
      pen.beginPath(); pen.arc(SIZE / 2, SIZE / 2 - 3, SIZE / 2 - 10, 0, TAU); pen.fill();
      // How thick the icing may run.
      pen.strokeStyle = "rgba(255, 250, 240, 0.16)";
      pen.lineWidth = width * 2 * UNIT;
      path(corners); pen.stroke();
      dots.forEach(([x, y], i) => {
        if (i < iced) return;
        pen.globalAlpha = level >= 3 && i > iced + 7 ? 0.18 : 0.9;
        pen.fillStyle = ICING;
        pen.beginPath(); pen.arc(x * UNIT, y * UNIT, 3.5, 0, TAU); pen.fill();
      });
      pen.globalAlpha = 1;
      if (iced > 0) {
        pen.strokeStyle = ICING;
        pen.lineWidth = Math.max(9, width * UNIT * 0.8);
        path(dots.slice(0, iced)); pen.lineTo(dots[iced - 1][0] * UNIT + 0.1, dots[iced - 1][1] * UNIT); pen.stroke();
      }
      if (iced < dots.length) {
        pen.strokeStyle = GOLD;
        pen.lineWidth = 5;
        pen.beginPath(); pen.arc(dots[iced][0] * UNIT, dots[iced][1] * UNIT, 11 + Math.sin(time * 8) * 2.5, 0, TAU); pen.stroke();
      }
      if (tip) {
        pen.fillStyle = "#e84a5f";
        pen.strokeStyle = ICING;
        pen.lineWidth = 3;
        pen.beginPath(); pen.arc(tip[0] * UNIT, tip[1] * UNIT, 7, 0, TAU); pen.fill(); pen.stroke();
      }
    }

    return {
      frame({ cast, mine, surface, layer, time, hold }) {
        if (performs && !hold) {
          io.signal("x", local.x);
          io.signal("y", local.y);
          io.signal("pipe", local.pipe ? 1 : 0);
        }
        const shown = (mine ?? cast[0])?.slots ?? { iced: 0, pen: 0, x: 0, y: 0 };
        const iced = hold ? 0 : shown.iced;
        const piping = !hold && (shown.pen > 0 || (performs && local.pipe));
        const tip = hold ? null : performs && local.pipe ? [local.x, local.y] : shown.pen ? [shown.x, shown.y] : null;
        paint(iced, tip, time);
        tally.set(count(cast, mine, (member) => `${Math.round((member.slots.iced / dots.length) * 100)}%`));

        lane(surface, layer, { label: "ICING", colour: GOLD });
        if (iced > 0) stretch(surface, layer, { from: 0, to: iced / dots.length, colour: ICING });
        const poses = Object.fromEntries(cast.map((member) => [member.seat, member.slots.pen ? { armR: 1.9 + Math.sin(time * 9) * 0.35, mouth: 0.3 } : {}]));
        const way = io.touch ? "your finger" : "the mouse";
        if (hold) return { say: `Follow the dots with ${way}, from the gold dot` };
        if (iced >= dots.length) {
          sign(surface, layer, { text: "ALL ICED!", colour: GOLD });
          return { say: "The biscuit is iced", poses };
        }
        if (!mine) {
          sign(surface, layer, { text: "ICING…", colour: INK });
          return { say: "They ice the biscuit", poses };
        }
        const begun = iced > 0;
        sign(surface, layer, { text: begun ? "ICE IT!" : "GOLD DOT", colour: GOLD, loud: !piping, time });
        if (!begun) return { say: `Put ${way} on the gold dot of the biscuit`, now: true, poses };
        return { say: piping ? "Follow the dots, stay on the line" : `Carry on from the gold ring with ${way}`, now: !piping, poses };
      },
      unmount() {},
    };
  },
};
