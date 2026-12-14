// Bare Thermometer, browser half: the thermometer to tap lies in the panel, the board shows the temperature and every mark.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { LANE, cursor, lane, laneX, mark, ring, sign } from "../../kit/widgets.js";
import { fracAt, fracOf, posOf } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const MISS = "#ff8a5c";
const deg = (value) => `${value < 0 ? "−" : ""}${Math.abs(value)}°`;
const under = LANE.y + LANE.h + 8;

export default {
  id: "bare-thermometer",
  name: "Bare Thermometer",
  hint: () => "How cold is it? Show me. My thermometer has lost its numbers.",
  how: "The sign names a temperature. Tap the thermometer where it sits: the closer, the better.",
  button: "TAP",

  mount(io) {
    const performs = io.role === "cast";
    const { rounds, span, tail, marked } = io.spec;
    const tube = el("div", "bare-thermometer-tube");
    const labels = el("div", "bare-thermometer-labels");
    const pin = el("span", "bare-thermometer-pin");
    const truth = el("span", "bare-thermometer-pin");
    truth.dataset.kind = "truth";
    const label = (at, text) => { const node = el("span", "", text); node.style.left = `${at * 100}%`; return node; };
    const low = label(0, "");
    const high = label(1, "");
    labels.append(low, high);
    if (marked) for (let n = 1; n < 10; n++) {
      const tick = el("span", "bare-thermometer-tick");
      tick.style.left = `${n * 10}%`;
      tube.append(tick);
      labels.append(label(n / 10, deg(n)));
    }
    tube.append(pin, truth);
    const box = el("div", "bare-thermometer");
    box.append(tube, labels);
    const tally = live("line tally");
    io.panel.replaceChildren(box, tally.node);

    let round = 0;
    let open = false;
    let pos = 0;
    let taps = 0;
    let tappedIn = -1;
    let drawn = "";
    const onDown = (event) => {
      if (!performs || !open || tappedIn === round) return;
      const rect = tube.getBoundingClientRect();
      pos = posOf((event.clientX - rect.left) / Math.max(1, rect.width));
      taps += 1;
      tappedIn = round;
      event.preventDefault();
    };
    tube.addEventListener("pointerdown", onDown);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        round = hold ? 0 : Math.min(shared.round ?? 0, rounds.length - 1);
        const scale = rounds[round];
        const want = fracOf(scale, scale.target);
        const closed = !hold && shared.at >= span - tail;
        open = !hold && !closed;
        if (performs && !hold) { io.signal("pos", pos); io.signal("taps", taps); }
        const shown = hold ? 0 : performs && tappedIn === round ? pos : (mine ?? cast[0])?.slots.pos ?? 0;
        const reveal = closed || (!hold && (mine || cast.length < 2 ? shown > 0 : cast.every((member) => member.slots.pos > 0)));

        const key = `${round}:${shown}:${reveal}:${open && performs && !shown}`;
        if (key !== drawn) {
          drawn = key;
          low.textContent = deg(scale.lo);
          high.textContent = deg(scale.hi);
          pin.hidden = shown === 0;
          pin.style.left = `${fracAt(shown) * 100}%`;
          truth.hidden = !reveal;
          truth.style.left = `${want * 100}%`;
          truth.dataset.label = deg(scale.target);
          tube.dataset.live = open && performs && !shown ? "1" : "0";
        }
        tally.set(`Round ${round + 1} of ${rounds.length} · ${count(cast, mine, (member) => `${member.slots.sum}%`)}`);

        lane(surface, layer, { label: deg(scale.lo), colour: INK });
        surface.text(layer, { x: LANE.x + LANE.w + 12, y: LANE.y + LANE.h / 2, value: deg(scale.hi), size: 17, weight: 800, align: "left", baseline: "middle", colour: INK, outline: OUTLINE });
        if (marked) for (let n = 1; n < 10; n++) {
          const x = laneX(n / 10);
          surface.trail(layer, { x, y: LANE.y + 3 }, { x, y: LANE.y + 13 }, { colour: INK, width: 2 });
          surface.text(layer, { x, y: under, value: String(n), size: 13, weight: 700, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
        }
        for (const member of cast) {
          const at = member === mine || cast.length < 2 ? shown : member.slots.pos;
          if (at > 0) mark(surface, layer, { at: fracAt(at), state: "done", colour: member.colour });
        }
        if (reveal) {
          cursor(surface, layer, { at: want, colour: PINE });
          if (!marked) surface.text(layer, { x: laneX(want), y: under, value: deg(scale.target), size: 16, weight: 800, align: "center", baseline: "top", colour: PINE, outline: OUTLINE });
        }
        const poses = Object.fromEntries(cast.map((member) => [member.seat, { armR: member.slots.pos > 0 ? 2.4 : 1.1 + Math.sin(time * 5) * 0.25, mouth: member.slots.pos > 0 ? 0.6 : 0 }]));

        const name = deg(scale.target);
        if (hold) {
          sign(surface, layer, { text: name, colour: GOLD });
          return { say: `Tap the thermometer where ${name} sits`, poses };
        }
        if (shown > 0) {
          const miss = Math.abs(fracAt(shown) - want);
          const off = Math.round(miss * (scale.hi - scale.lo));
          sign(surface, layer, { text: miss <= 0.05 ? "SPOT ON!" : miss < 0.125 ? "CLOSE" : "TOO FAR", colour: miss <= 0.05 ? GOLD : miss < 0.125 ? INK : MISS });
          return { say: off === 0 ? `Right on ${name}` : `${name} is at the green line: ${off}° off`, poses };
        }
        if (closed) {
          sign(surface, layer, { text: "TOO SLOW", colour: MISS });
          return { say: `Too slow: ${name} is at the green line`, poses };
        }
        ring(surface, layer, { x: 640, y: 182, r: 15, part: 1 - shared.at / (span - tail), colour: GOLD });
        sign(surface, layer, { text: name, colour: GOLD, loud: performs, time });
        if (!performs) return { say: `They find ${name} on the thermometer`, poses };
        return { say: `Tap the thermometer where ${name} sits`, now: true, poses };
      },
      unmount() {
        tube.removeEventListener("pointerdown", onDown);
        io.panel.replaceChildren();
      },
    };
  },
};
