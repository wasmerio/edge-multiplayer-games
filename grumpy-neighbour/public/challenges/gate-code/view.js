// Gate Code, browser half: every guess stays on the board with a lamp under each bauble; the panel holds the bauble keys.
import { ENTRY, GUESSES, lampsOf, unpack } from "./rules.js";
import { el, live, sheet } from "../../kit/panel.js";
import { DARK, GOLD, INK, OUTLINE, PALETTE } from "../../art/theme.js";
import { sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));
const BACK = "rgba(8, 12, 28, 0.72)";
const TOP = 90;
const PITCH = 34;
const GAP = 28;

// One guess: its baubles, and under each the lamp when the guess has been tried.
function row(surface, layer, { x, y, kinds, lamps, number, active, time }) {
  surface.text(layer, { x: x - (kinds.length / 2) * GAP - 8, y, value: String(number), size: 12, weight: 700, align: "right", baseline: "middle", colour: INK, alpha: active || lamps ? 0.9 : 0.4 });
  kinds.forEach((kind, i) => {
    const at = x + (i - (kinds.length - 1) / 2) * GAP;
    if (!kind) { surface.disc(layer, { x: at, y, r: active ? 9 + Math.sin(time * 6) : 8, colour: active ? GOLD : INK, stroke: 2, alpha: active ? 0.9 : 0.25 }); return; }
    surface.disc(layer, { x: at, y, r: 10, colour: PALETTE[kind - 1] });
    surface.text(layer, { x: at, y: y + 0.5, value: String(kind), size: 12, weight: 900, align: "center", baseline: "middle", colour: DARK });
    if (!lamps) return;
    if (lamps[i] === 2) surface.disc(layer, { x: at, y: y + 16, r: 4.5, colour: GOLD, glow: { colour: GOLD, blur: 10 } });
    else if (lamps[i] === 1) surface.disc(layer, { x: at, y: y + 16, r: 3.5, colour: GOLD, stroke: 2 });
    else surface.disc(layer, { x: at, y: y + 16, r: 3, colour: INK, alpha: 0.22 });
  });
}

export default {
  id: "gate-code",
  name: "Gate Code",
  hint: () => "I forgot my own gate code. You clever lot can work it out.",
  how: "Guess the code of baubles. Under each bauble a gold lamp means right place, a ring means wrong place, dark means not in the code.",
  button: "TRY CODE",

  mount(io) {
    const { size, kinds, max, par, code } = io.spec;
    const performs = io.role === "cast";
    const entry = [];
    const tally = live("line tally");
    const keys = el("div", "gate-code-keys");
    const buttons = [];
    const press = (kind) => {
      if (kind === 0) entry.pop();
      else if (entry.length < size && !entry.includes(kind)) entry.push(kind);
    };
    const add = (kind, label) => {
      const button = el("button", "gate-code-key", label);
      button.type = "button";
      button.tabIndex = -1;
      if (kind) button.style.setProperty("--key", PALETTE[kind - 1]);
      button.addEventListener("pointerdown", (event) => { event.preventDefault(); press(kind); });
      keys.append(button);
      buttons.push(button);
    };
    for (let kind = 1; kind <= kinds; kind++) add(kind, String(kind));
    add(0, "⌫");
    const onKey = (event) => {
      if (event.key === "Backspace") press(0);
      else if (event.key >= "1" && event.key <= String(kinds)) press(Number(event.key));
    };
    if (performs) addEventListener("keydown", onKey);
    io.panel.replaceChildren(...(performs ? [keys] : []), tally.node);
    let seen = -1;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        let tries = GUESSES.map((name) => shared[name] || 0).filter((value) => value > 0).map((value) => unpack(value, size));
        if (!tries.length) tries = io.spec.given;
        if (tries.length !== seen) { seen = tries.length; entry.length = 0; }
        if (performs && !hold) ENTRY.forEach((name, i) => io.signal(name, entry[i] || 0));
        const shown = cast[0]?.slots ?? {};
        const typing = performs && entry.length ? entry : ENTRY.map((name) => shown[name] || 0).filter((kind) => kind > 0);
        const solved = tries.length > 0 && tries[tries.length - 1].every((kind, i) => kind === code[i]);
        const over = solved || tries.length >= max;
        buttons.forEach((button, i) => { const used = i < kinds && entry.includes(i + 1) ? "1" : "0"; if (button.dataset.used !== used) button.dataset.used = used; });
        tally.set(solved ? `Open in ${tries.length}!` : `Guess ${Math.min(max, tries.length + 1)} of ${max} · open it in ${par} to delight`);

        const columns = max > 4 ? 2 : 1;
        const width = columns * 170 + 30;
        surface.box(layer, { x: 400 - width / 2, y: 70, w: width, h: 168, radius: 14, colour: BACK });
        surface.box(layer, { x: 400 - width / 2, y: 70, w: width, h: 168, radius: 14, colour: solved ? GOLD : INK, stroke: 2, alpha: 0.7 });
        for (let n = 0; n < max; n++) {
          const x = columns === 1 ? 406 : n < 4 ? 320 : 494;
          const y = TOP + (n % 4) * PITCH;
          const active = n === tries.length && !over;
          const filled = tries[n] ?? Array.from({ length: size }, (_, i) => (active ? typing[i] || 0 : 0));
          row(surface, layer, { x, y, kinds: filled, lamps: tries[n] ? lampsOf(tries[n], code) : null, number: n + 1, active, time });
        }
        surface.text(layer, { x: 400, y: 227, value: columns === 1 ? "GOLD right · RING moves · DARK out" : "GOLD right place · RING wrong place · DARK not in it", size: 11, weight: 700, align: "center", baseline: "middle", colour: INK, outline: OUTLINE });

        const poses = {};
        for (const member of cast) poses[member.seat] = { armR: -0.5 - 0.4 * typing.length, bob: solved ? Math.abs(Math.sin(time * 8)) : 0, mouth: solved ? 1 : 0 };
        if (solved) { sign(surface, layer, { text: "OPEN!", colour: GOLD, loud: true, time }); return { say: "The gate is open!", poses }; }
        if (over) { sign(surface, layer, { text: "LOCKED", colour: INK }); return { say: "No guesses left", poses }; }
        if (!performs) return { say: "They work out the gate code", poses };
        if (hold) return { say: `Find the code: ${size} different baubles`, poses };
        if (entry.length < size) return { say: io.touch ? `Tap ${size} baubles for your guess` : `Pick ${size} baubles with the keys 1 to ${kinds}`, poses };
        return { key: "act", say: "Try this code", now: true, poses };
      },
      unmount() { removeEventListener("keydown", onKey); keys.remove(); },
    };
  },
};
