// Giant and Mouse, browser half: a lane of voices to do, a loudness gauge and a pitch gauge beside it.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, WARM } from "../../art/theme.js";
import { cursor, gauge, lane, sign, stretch } from "../../kit/widgets.js";
import { WHO, phaseAt } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const NAMES = ["GIANT", "MOUSE", "GRUMPY MOUSE", "SLEEPY GIANT"];
const SAY = ["Low and loud like a giant", "High and soft like a mouse", "High and loud like a grumpy mouse", "Low and soft like a sleepy giant"];
const LOW = 15;
const HIGH = 90;
const part = (pitch) => Math.max(0, Math.min(1, (pitch - LOW) / (HIGH - LOW)));

function pitchBar(surface, layer, { value, home, want }) {
  const x = 556;
  const y = 150;
  const h = 120;
  surface.box(layer, { x, y, w: 26, h, radius: 8, colour: "rgba(8, 12, 28, 0.72)" });
  if (value > 0) surface.disc(layer, { x: x + 13, y: y + h - 3 - part(value) * (h - 6), r: 8, colour: want === undefined ? INK : GOLD });
  surface.box(layer, { x, y, w: 26, h, radius: 8, colour: INK, stroke: 2, alpha: 0.8 });
  const ly = y + h - 3 - part(home) * (h - 6);
  surface.trail(layer, { x: x - 6, y: ly }, { x: x + 32, y: ly }, { colour: WARM, width: 3 });
  surface.text(layer, { x: x + 13, y: y + h + 8, value: "pitch", size: 12, weight: 700, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
}

export default {
  id: "giant-and-mouse",
  name: "Giant and Mouse",
  hint: () => "Speak up! No, deeper. No, squeakier. Make up my mind for me.",
  how: "Say a soft hello, then a loud one. Then sound like each character: giant, mouse and more.",
  button: "VOICE",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    const performs = io.role === "cast";
    const pick = { pitch: 49, level: 70 };
    const stand = el("div", "giant-and-mouse-stand");
    const buttons = [];
    for (const [key, value, text] of [["pitch", 35, "LOW"], ["pitch", 49, "MIDDLE"], ["pitch", 63, "HIGH"], ["gap"], ["level", 70, "SOFT"], ["level", 235, "LOUD"]]) {
      if (key === "gap") { stand.append(el("span", "giant-and-mouse-gap")); continue; }
      const button = el("button", "", text);
      button.type = "button";
      button.onclick = () => { pick[key] = value; for (const each of buttons) each.node.setAttribute("aria-pressed", String(pick[each.key] === each.value)); };
      button.setAttribute("aria-pressed", String(pick[key] === value));
      buttons.push({ node: button, key, value });
      stand.append(button);
    }
    io.panel.replaceChildren(state.node, tally.node);
    let standing = false;
    if (performs) io.sensors.open("level");

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        const off = performs && !ready && status !== "opening";
        if (off !== standing) { standing = off; if (off) io.panel.append(stand); else stand.remove(); }
        if (ready) {
          const got = io.sensors.read("level");
          io.signal("pitch", got.pitch ?? 0);
          io.signal("level", got.level ?? 0);
        } else if (off && !hold) {
          io.signal("pitch", pick.pitch);
          io.signal("level", pick.level);
        }
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but your pitch and loudness."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : "Your microphone is off, so the buttons stand in: pick a pitch and a volume for each voice.");
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${io.spec.phases.filter((p) => p.kind === "voice").length}`));

        const total = io.spec.total;
        const tick = hold ? 0 : shared.cursor;
        const phase = io.spec.phases[Math.max(0, phaseAt(io.spec, tick))];
        lane(surface, layer, { label: phase.kind === "voice" ? NAMES[phase.who] : "HELLO", colour: phase.kind === "voice" ? GOLD : INK });
        for (const each of io.spec.phases) {
          if (each.kind !== "lead") stretch(surface, layer, { from: each.from / total, to: (each.from + each.len) / total, colour: each.kind === "voice" ? GOLD : WARM, alpha: each.kind === "voice" ? 0.3 + 0.2 * WHO[each.who].loud : 0.3 });
        }
        cursor(surface, layer, { at: tick / total });

        const shown = mine ?? cast[0];
        const pitch = shown?.slots.pitch ?? 0;
        const level = shown?.slots.level ?? 0;
        const home = shared.home || 49;
        const line = (shared.line || 140) / 255;
        const poses = {};
        for (const member of cast) {
          const high = member.slots.pitch > home;
          poses[member.seat] = { mouth: Math.min(1, member.slots.level / 200), armL: high ? -2.4 : -0.4, armR: high ? 2.4 : 0.4, bob: Math.sin(time * 8) * 0.1 };
        }
        gauge(surface, layer, { value: level / 255, line, colour: GOLD, label: "loud" });
        pitchBar(surface, layer, { value: pitch, home, want: phase.kind === "voice" ? phase.who : undefined });

        if (hold || phase.kind === "lead") { if (!hold) sign(surface, layer, { text: "READY…", colour: INK }); return { say: "Get ready to talk", poses }; }
        if (phase.kind === "soft") { sign(surface, layer, { text: "SOFT HELLO", colour: INK }); return { say: "Say a soft hello", poses }; }
        if (phase.kind === "loud") { sign(surface, layer, { text: "LOUD HELLO", colour: GOLD, loud: true, time }); return { say: "Say a loud hello", poses }; }
        sign(surface, layer, { text: NAMES[phase.who], colour: GOLD, loud: true, time });
        return { say: SAY[phase.who], now: Boolean(mine), poses };
      },
      unmount() { stand.remove(); },
    };
  },
};
