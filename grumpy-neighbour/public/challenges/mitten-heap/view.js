// Mitten Heap, browser half: the sign in the panel shows one mitten, the heap under it is tapped to find it.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { lane, mark, ring, sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const SVG = Object.assign(document.createElement("template"), { innerHTML: "<svg></svg>" }).content.firstChild.namespaceURI;
const HUES = ["#e8505b", "#4f8fe8", "#f0b94a", "#58c48a", "#b36ae0", "#f08a4b"];
const PATTERNS = ["plain", "striped", "dotted", "zigzag", "checked", "crossed"];
const CUFFS = ["plain cuff", "ribbed cuff", "folded cuff", "banded cuff", "scalloped cuff"];
const tagOf = (round) => 1 + (round % 8) * 32;
let uid = 0;

function svg(tag, attrs, ...kids) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...kids);
  return node;
}

function patternOf(kind) {
  const ink = { stroke: "#fff", "stroke-opacity": "0.85", fill: "none", "stroke-width": "2.2" };
  const parts = [];
  if (kind === 1) for (let y = 9; y < 34; y += 6) parts.push(svg("path", { ...ink, d: `M8 ${y}H32` }));
  if (kind === 2) for (let y = 10; y < 34; y += 7) for (let x = 13; x < 32; x += 8) parts.push(svg("circle", { cx: x + (y % 14 ? 4 : 0), cy: y, r: 1.9, fill: "#fff", "fill-opacity": "0.85" }));
  if (kind === 3) for (let y = 8; y < 34; y += 8) parts.push(svg("path", { ...ink, d: `M8 ${y}l6 5l6 -5l6 5l6 -5` }));
  if (kind === 4) for (let y = 8; y < 34; y += 8) for (let x = 8; x < 32; x += 8) if (((x + y) / 8) % 2) parts.push(svg("rect", { x, y, width: 8, height: 8, fill: "#fff", "fill-opacity": "0.55" }));
  if (kind === 5) for (let y = 11; y < 34; y += 8) for (let x = 13; x < 32; x += 9) parts.push(svg("path", { ...ink, "stroke-width": "1.8", d: `M${x - 2.5} ${y - 2.5}l5 5M${x + 2.5} ${y - 2.5}l-5 5` }));
  return parts;
}

function cuffOf(kind) {
  const dark = { fill: "#fff", "fill-opacity": "0.9" };
  const parts = [svg("rect", { x: 8, y: 35, width: 24, height: 11, rx: 2, fill: "#2a3350" })];
  if (kind === 1) for (let x = 11; x < 32; x += 4) parts.push(svg("rect", { ...dark, x, y: 36, width: 1.8, height: 9 }));
  if (kind === 2) parts.push(svg("rect", { ...dark, x: 5, y: 35, width: 30, height: 5, rx: 2 }));
  if (kind === 3) parts.push(svg("rect", { ...dark, x: 8, y: 37, width: 24, height: 2 }), svg("rect", { ...dark, x: 8, y: 42, width: 24, height: 2 }));
  if (kind === 4) for (let x = 11; x < 32; x += 6) parts.push(svg("circle", { ...dark, cx: x, cy: 45, r: 2.6 }));
  return parts;
}

function mitten(look, size) {
  const clip = `mh${uid++}`;
  const body = "M9 36V17Q9 3 20 3Q31 3 31 17V36Z";
  const thumb = svg("ellipse", { cx: look.thumb ? 33 : 7, cy: 24, rx: 4.5, ry: 8, fill: HUES[look.hue], stroke: "#0008", "stroke-width": "1", transform: `rotate(${look.thumb ? 25 : -25} ${look.thumb ? 33 : 7} 24)` });
  return svg("svg", { viewBox: "0 0 40 48", width: size, height: size * 1.2 },
    svg("clipPath", { id: clip }, svg("path", { d: body })),
    thumb, svg("path", { d: body, fill: HUES[look.hue] }),
    svg("g", { "clip-path": `url(#${clip})` }, ...patternOf(look.pattern)),
    svg("path", { d: body, fill: "none", stroke: "#0008", "stroke-width": "1" }),
    ...cuffOf(look.cuff));
}

const describe = (look) => `${PATTERNS[look.pattern]}, ${CUFFS[look.cuff]}, thumb on the ${look.thumb ? "right" : "left"}`;

export default {
  id: "mitten-heap",
  name: "Mitten Heap",
  hint: () => "He dropped a mitten somewhere in the heap by the door.",
  how: "The sign shows one mitten. Tap that exact mitten in the heap before the ring closes.",
  button: "TAP",

  mount(io) {
    const performs = io.role === "cast";
    const specs = io.spec.rounds;
    const face = el("div", "mitten-face");
    const words = el("p", "mitten-words");
    const grid = el("div", "mitten-grid");
    const tally = live("line tally");
    io.panel.replaceChildren(el("div", "mitten-sign", ""), grid, tally.node);
    const signBox = io.panel.firstChild;
    signBox.append(face, words);
    let shown = -1;
    let chosen = -1;
    let state = { hold: true, open: false, round: 0, answer: -1, picked: -1 };
    const buttons = [];

    function build(round) {
      shown = round;
      chosen = -1;
      const { target, heap } = specs[round];
      face.replaceChildren(mitten(target, 60));
      words.textContent = describe(target);
      buttons.length = 0;
      grid.replaceChildren(...heap.map((look, i) => {
        const button = el("button", "mitten-cell");
        button.type = "button";
        button.append(mitten(look, 38));
        button.addEventListener("click", () => {
          if (performs && state.open && chosen < 0) chosen = i;
        });
        buttons.push(button);
        return button;
      }));
    }

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const round = Math.min(shared.round, specs.length - 1);
        if (round !== shown) build(round);
        const open = !hold && shared.off < io.spec.ring;
        const first = mine ?? cast[0];
        const picked = performs && chosen >= 0 ? chosen : (first?.slots.pick ?? 0) - 1;
        state = { hold, open, round, answer: specs[round].answer, picked };
        if (performs && !hold) io.signal("pick", chosen >= 0 ? tagOf(round) + chosen : 0);
        buttons.forEach((button, i) => {
          const status = open ? (i === picked ? "mine" : "") : hold ? "" : i === state.answer ? "answer" : i === picked ? "wrong" : "";
          if (button.dataset.state !== status) button.dataset.state = status;
          button.disabled = !(performs && open && chosen < 0);
        });
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${specs.length}`));

        lane(surface, layer, { label: "HEAP", colour: GOLD });
        specs.forEach((_, i) => mark(surface, layer, { at: (i + 0.5) / specs.length, state: i < round || (i === round && !open && !hold) ? "done" : i === round ? "todo" : "wait", colour: GOLD, time }));
        const left = hold ? 1 : open ? 1 - shared.off / io.spec.ring : 0;
        ring(surface, layer, { x: 632, y: 190, r: 22, part: left, colour: left < 0.25 ? "#ff8a5c" : INK });
        const found = picked === state.answer;
        const poses = Object.fromEntries(cast.map((member) => [member.seat, { armR: member.slots.pick ? 2.6 : 0.9 }]));
        if (hold) {
          sign(surface, layer, { text: "FIND IT", colour: INK });
          return { say: "Find the mitten from the sign", poses };
        }
        if (!open) {
          sign(surface, layer, { text: picked < 0 ? "TOO LATE" : found ? "FOUND IT!" : "NOT THAT ONE", colour: found ? GOLD : INK });
          return { say: "The right mitten is lit up", poses };
        }
        sign(surface, layer, { text: performs && picked < 0 ? "FIND IT!" : performs ? "LOCKED IN" : "THEY SEARCH", colour: GOLD, loud: performs && picked < 0, time });
        return { say: performs ? "Tap the mitten that matches the sign" : "They search the heap", now: performs && picked < 0, poses };
      },
      unmount() {},
    };
  },
};
