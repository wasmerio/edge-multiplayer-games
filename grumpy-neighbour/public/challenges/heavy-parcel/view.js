// Heavy Parcel, browser half: the scales on the board, one button per parcel in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE, WOOD, shade } from "../../art/theme.js";
import { lane, stretch } from "../../kit/widgets.js";
import { ASKS, SHAPES, code } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));
const MISS = "#ff8a5c";
const COLOURS = ["#c9a26b", "#e84a5f", "#4d8dff", "#52b788"];
const ARM = 44;

function parcel(surface, layer, shape, x, y) {
  const colour = COLOURS[shape];
  if (shape === 0) {
    surface.ellipse(layer, { x, y: y + 2, rx: 14, ry: 11, colour });
    surface.box(layer, { x: x - 4, y: y - 14, w: 8, h: 7, radius: 2, colour: shade(colour, -0.3) });
  } else if (shape === 1) {
    surface.box(layer, { x: x - 12, y: y - 10, w: 24, h: 22, radius: 3, colour });
    surface.box(layer, { x: x - 2, y: y - 10, w: 4, h: 22, colour: GOLD });
    surface.box(layer, { x: x - 12, y: y - 1, w: 24, h: 4, colour: GOLD });
  } else if (shape === 2) {
    surface.box(layer, { x: x - 13, y: y - 7, w: 26, h: 19, radius: 3, colour });
    surface.ellipse(layer, { x, y: y - 7, rx: 13, ry: 5, colour: shade(colour, 0.5) });
    surface.box(layer, { x: x - 13, y: y + 7, w: 26, h: 3, colour: GOLD });
  } else {
    surface.box(layer, { x: x - 9, y: y - 9, w: 18, h: 21, radius: 6, colour });
    surface.box(layer, { x: x - 7, y: y - 14, w: 14, h: 6, radius: 2, colour: INK });
  }
}

// One balance: the heavier side hangs lower. `rings` maps a shape to the colour of the ring around it.
function scale(surface, layer, { x, weigh, time, rings }) {
  const y = 172;
  const tilt = (weigh.down ? 1 : -1) * 0.27 + Math.sin(time * 2 + weigh.sway) * 0.025;
  surface.trail(layer, { x, y }, { x, y: y + 66 }, { colour: WOOD, width: 7 });
  surface.box(layer, { x: x - 26, y: y + 64, w: 52, h: 7, radius: 3, colour: WOOD });
  [[-1, weigh.left], [1, weigh.right]].forEach(([side, shape]) => {
    const end = { x: x + side * Math.cos(tilt) * ARM, y: y + side * Math.sin(tilt) * ARM };
    const plate = end.y + 36;
    surface.trail(layer, { x, y }, end, { colour: INK, width: 5 });
    for (const edge of [-19, 19]) surface.trail(layer, end, { x: end.x + edge, y: plate }, { colour: INK, width: 1.5, alpha: 0.7 });
    surface.box(layer, { x: end.x - 21, y: plate, w: 42, h: 4, radius: 2, colour: INK });
    if (rings[shape]) surface.disc(layer, { x: end.x, y: plate - 13, r: 20, colour: rings[shape], stroke: 4, glow: { colour: rings[shape], blur: 10 } });
    parcel(surface, layer, shape, end.x, plate - 13);
    surface.text(layer, { x: end.x, y: plate + 8, value: SHAPES[shape], size: 11, weight: 800, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
  });
  surface.disc(layer, { x, y, r: 6, colour: GOLD });
}

export default {
  id: "heavy-parcel",
  name: "Heavy Parcel",
  hint: () => "I am not lifting them all. Work out which one is heaviest.",
  how: "The scales weigh the parcels two at a time: the heavier one hangs lower. Tap the parcel the question asks for.",
  button: "PICK",

  mount(io) {
    const performs = io.role === "cast";
    const tally = live("line tally");
    const buttons = SHAPES.map((name, shape) => {
      const button = el("button", "heavy-parcel-pick", name);
      button.type = "button";
      button.style.setProperty("--parcel", COLOURS[shape]);
      button.addEventListener("click", () => choose(shape));
      return button;
    });
    const row = el("div", "heavy-parcel-row");
    row.append(...buttons);
    io.panel.replaceChildren(...(performs ? [row] : []), tally.node);
    let at = 0;
    let open = false;
    let local = null;
    let drawn = "";
    function choose(shape) {
      if (!performs || !open || local?.round === at || !io.spec.rounds[at].shapes.includes(shape)) return;
      local = { round: at, shape };
    }
    // The number keys pick the buttons from left to right.
    const onKey = (event) => { const shape = io.spec.rounds[at].shapes[Number(event.key) - 1]; if (shape !== undefined) choose(shape); };
    if (performs && !io.touch) addEventListener("keydown", onKey);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const total = io.spec.rounds.length;
        at = hold ? 0 : Math.min(shared.round, total - 1);
        const round = io.spec.rounds[at];
        const slots = hold ? null : (mine ?? cast[0])?.slots;
        const ok = slots?.ok ?? 0;
        const mineNow = local?.round === at ? local.shape : -1;
        const picked = slots?.pick ? slots.pick - 1 : mineNow;
        open = performs && !hold && !slots?.pick;
        if (performs && !hold) io.signal("pick", mineNow >= 0 ? code(at, mineNow) : 0);

        const key = `${at}:${picked}:${ok}`;
        if (key !== drawn) {
          drawn = key;
          let n = 0;
          buttons.forEach((button, shape) => {
            button.hidden = !round.shapes.includes(shape);
            if (!button.hidden) button.textContent = io.touch ? SHAPES[shape] : `${++n} · ${SHAPES[shape]}`;
            button.disabled = picked >= 0;
            button.dataset.state = ok && shape === round.answer ? "right" : shape === picked ? (ok ? "wrong" : "picked") : "";
          });
        }
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${total}`));

        const rings = {};
        if (picked >= 0) rings[picked] = ok === 2 ? MISS : GOLD;
        if (ok) rings[round.answer] = PINE;
        lane(surface, layer, { label: `${at + 1} OF ${total}`, colour: ok ? INK : GOLD });
        stretch(surface, layer, { from: 0, to: hold ? 1 : shared.left / io.spec.span, colour: GOLD, alpha: ok ? 0.35 : 1 });
        round.scales.forEach((weigh, i) => scale(surface, layer, { x: 400 + (i - (round.scales.length - 1) / 2) * 160, weigh: { ...weigh, sway: round.sway + i }, time, rings }));
        const ask = ASKS[round.ask];
        const line = ok === 1 ? ["RIGHT!", PINE] : ok === 2 ? [`NO: THE ${SHAPES[round.answer]}`, MISS] : [`WHICH IS THE ${ask}?`, GOLD];
        surface.text(layer, { x: 400, y: 146, value: line[0], size: 24, weight: 900, align: "center", baseline: "middle", colour: line[1], outline: OUTLINE });

        const poses = Object.fromEntries(cast.map((member) => [member.seat, member.slots.ok === 1 ? { armL: 2.6, armR: 2.6, mouth: 0.8 } : member.slots.ok === 2 ? { armL: 0.05, armR: 0.05 } : { armR: 1.9 }]));
        if (!performs) return { say: `They pick the ${ask.toLowerCase()} parcel`, poses };
        if (ok) return { say: ok === 1 ? "Right!" : `No: it was the ${SHAPES[round.answer].toLowerCase()}`, poses };
        const how = io.touch ? "Tap" : "Click";
        if (io.spec.level === 0) return { say: `${how} the parcel hanging lower`, now: !hold, poses };
        return { say: `${how} the ${ask.toLowerCase()} parcel`, now: !hold, poses };
      },
      unmount() { removeEventListener("keydown", onKey); },
    };
  },
};
