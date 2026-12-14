// Hold Your Note, browser half: the lane is one octave of notes, each hummed note leaves a shaded band.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { cursor, gauge, lamps, lane, mark, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const CLASSES = 24;
const KEEP = 3;
const PADS = 12;

const bandsOf = (shared) => {
  const list = [];
  for (let c = 0; c < CLASSES; c++) if ((c < 16 ? shared.low >> c : shared.high >> (c - 16)) & 1) list.push(c);
  return list;
};

export default {
  id: "hold-your-note",
  name: "Hold Your Note",
  hint: () => "Three voices, three notes. One at a time. No two alike.",
  how: "Hum one steady note when it is your turn. Pick a note far from the shaded bands, and hold it.",
  button: "HUM",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    const pads = el("div", "hyn-pads");
    pads.hidden = true;
    const picked = { note: -1 };
    const buttons = Array.from({ length: PADS }, (_, k) => {
      const pad = el("button", "hyn-pad", String(k + 1));
      pad.type = "button";
      pad.addEventListener("pointerdown", () => {
        picked.note = k * (CLASSES / PADS);
        buttons.forEach((b, i) => b.classList.toggle("on", i === k));
      });
      return pad;
    });
    pads.append(...buttons);
    io.panel.replaceChildren(state.node, tally.node, pads);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const got = status === "ready" ? io.sensors.read("level") : {};
        const mine_turn = Boolean(mine) && !hold && mine.seat === cast[shared.holder]?.seat;
        const stand = performs && status !== "ready" && status !== "opening";
        pads.hidden = !stand;
        if (status === "ready" && !hold) io.signal("pitch", got.pitch ?? 0);
        else if (stand && !hold) io.signal("pitch", picked.note < 0 ? 0 : 128 + 25 + picked.note);
        const button = io.touch ? "the round button" : "Space";
        state.set(!performs ? "" : status === "ready" ? "Your microphone is on. Nothing leaves this device but the note's pitch."
          : status === "opening" ? "Allow the microphone when the browser asks…"
            : `Your microphone is off, so pick a note below (low to high) and hold ${button} to hum it.`);
        tally.set(`Notes held: ${hold ? 0 : Math.min(shared.turn, io.spec.turns)} of ${io.spec.turns}`);

        lane(surface, layer, { label: "NOTES", colour: GOLD });
        const bands = hold ? [] : bandsOf(shared);
        const draw = (from, to) => stretch(surface, layer, { from: from / CLASSES, to: to / CLASSES, colour: WARM, alpha: 0.6 });
        for (const c of bands) {
          draw(Math.max(0, c - KEEP + 0.5), Math.min(CLASSES, c + KEEP + 0.5));
          if (c - KEEP + 0.5 < 0) draw(c - KEEP + 0.5 + CLASSES, CLASSES);
          if (c + KEEP + 0.5 > CLASSES) draw(0, c + KEEP + 0.5 - CLASSES);
          mark(surface, layer, { at: (c + 0.5) / CLASSES, state: "done", colour: WARM });
        }
        if (!hold && shared.live) cursor(surface, layer, { at: (shared.live - 0.5) / CLASSES, colour: GOLD });
        lamps(surface, layer, { cast, lit: (member) => member.seat === cast[shared.holder]?.seat });
        const turn = hold ? null : cast[shared.holder];
        gauge(surface, layer, { value: hold ? 0 : shared.run / io.spec.need, line: 0.95, label: "hold" });

        const poses = {};
        if (turn) poses[turn.seat] = { mouth: shared.live ? 0.6 + Math.sin(time * 9) * 0.2 : 0.1, bob: shared.live ? 0.3 : 0 };
        if (hold || shared.turn === 0 && shared.into < 15) {
          if (!hold) sign(surface, layer, { text: "READY…", colour: INK });
          return { say: "Hum one steady note that no shaded band covers", poses };
        }
        if (!turn) return { say: "Hum one steady note that no shaded band covers", poses };
        if (mine_turn) {
          sign(surface, layer, { text: shared.run > 0 ? "HOLD IT!" : "HUM!", colour: GOLD, loud: shared.run === 0, time });
          if (stand) return { key: "act", say: "Pick a note away from the shaded bands, then hold the button", now: shared.run === 0, poses };
          return { say: "Hum a note outside the bands, and hold it", now: shared.run === 0, poses };
        }
        sign(surface, layer, { text: `${turn.name}'s note`.toUpperCase(), colour: INK });
        return { say: `${turn.name} hums now: wait for your turn`, poses };
      },
      unmount() { pads.remove(); },
    };
  },
};
