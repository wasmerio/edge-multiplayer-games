// Carol Steps, browser half: the steps as a staircase on the lane, the hum as a dot on a ladder around home.
import { AWAY, NEAR, SLIDE, STAND, stepAt } from "./rules.js";
import { el, live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { LANE, cursor, lane, laneX, sign } from "../../kit/widgets.js";

const WORD = { 1: "HIGH", 0: "HOME", [-1]: "LOW" };
const COLOUR = { 1: GOLD, 0: INK, [-1]: PINE };
const BACK = "rgba(8, 12, 28, 0.72)";
const LADDER = { x: 632, y: 150, w: 26, h: 120, reach: 9 };
const rung = (off) => LADDER.y + LADDER.h / 2 - (Math.max(-LADDER.reach, Math.min(LADDER.reach, off)) / LADDER.reach) * (LADDER.h / 2 - 4);

// The hum against the three bands: the asked band is lit, the dot is the voice.
function ladder(surface, layer, { off, voiced, asked, ok }) {
  const { x, y, w, h } = LADDER;
  surface.box(layer, { x, y, w, h, radius: 8, colour: BACK });
  const bands = [[1, y + 3, rung(AWAY) - y - 3], [0, rung(NEAR), rung(-NEAR) - rung(NEAR)], [-1, rung(-AWAY), y + h - 3 - rung(-AWAY)]];
  for (const [kind, top, tall] of bands) {
    surface.box(layer, { x: x + 3, y: top, w: w - 6, h: tall, radius: 5, colour: COLOUR[kind], alpha: kind === asked ? 0.9 : 0.22 });
    surface.text(layer, { x: x - 8, y: top + tall / 2, value: WORD[kind], size: 12, weight: 800, align: "right", baseline: "middle", colour: COLOUR[kind], outline: OUTLINE, alpha: kind === asked ? 1 : 0.55 });
  }
  surface.box(layer, { x, y, w, h, radius: 8, colour: INK, stroke: 2, alpha: 0.8 });
  if (voiced) surface.disc(layer, { x: x + w / 2, y: rung(off), r: 8, colour: ok ? "#ffffff" : "#ff8a5c", glow: ok ? { colour: GOLD, blur: 12 } : undefined });
}

export default {
  id: "carol-steps",
  name: "Carol Steps",
  hint: () => "My old carol went up and down. Can anyone still hum it?",
  how: "Hum one steady note: that is home. Then slide your hum HIGH, back HOME or LOW as each step asks.",
  button: "HUM",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    const keys = el("p", "line");
    const held = { up: false, down: false };
    const pad = (text, which) => {
      const button = el("button", "quiet", text);
      button.type = "button";
      button.addEventListener("pointerdown", () => { held[which] = true; });
      for (const off of ["pointerup", "pointerleave", "pointercancel"]) button.addEventListener(off, () => { held[which] = false; });
      return button;
    };
    keys.append(pad("▲ HIGH", "up"), " ", pad("▼ LOW", "down"));
    keys.hidden = true;
    io.panel.replaceChildren(state.node, keys, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    const onKey = (event) => {
      if (event.key === "ArrowUp") held.up = event.type === "keydown";
      if (event.key === "ArrowDown") held.down = event.type === "keydown";
    };
    if (performs) { addEventListener("keydown", onKey); addEventListener("keyup", onKey); }
    const act = io.touch ? "the round button" : "Space";
    const [up, down] = io.touch ? ["▲ HIGH", "▼ LOW"] : ["the ↑ key", "the ↓ key"];

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const got = status === "ready" ? io.sensors.read("level") : {};
        // With no pitch reading the button hums home and two keys slide the note.
        const voice = got.pitch !== undefined;
        if (performs && !hold) io.signal("pitch", voice ? got.pitch : held.up ? STAND + SLIDE : held.down ? STAND - SLIDE : 0);
        if (keys.hidden !== (voice || !performs)) keys.hidden = voice || !performs;
        state.set(!performs ? ""
          : voice ? "Your microphone is on. Nothing leaves this device but the pitch of your hum."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `No hum is heard from this device: hold ${act} to hum home, ${up} to go high, ${down} to go low.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const { steps, total, lead } = io.spec;
        const shown = mine ?? cast[0];
        const slots = shown?.slots ?? { rel: 0, home: 0, heard: 0, ok: 0 };
        const at = hold ? null : stepAt(io.spec, shared.cursor);
        const asked = at ? at.step.kind : 0;
        const homing = !hold && !slots.home;
        lane(surface, layer, { label: homing || hold ? "HUM" : WORD[asked], colour: COLOUR[asked] });
        const bar = (from, len, kind, alpha) => surface.box(layer, { x: laneX(from / total) + 1, y: LANE.y + 16 - kind * 10, w: Math.max(4, (len / total) * LANE.w - 2), h: 10, radius: 4, colour: COLOUR[kind], alpha });
        bar(0, lead, 0, 0.4);
        steps.forEach((step, i) => bar(step.from, step.len, step.kind, at?.index === i ? 1 : 0.6));
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / total });
        const voiced = slots.rel > 0;
        ladder(surface, layer, { off: slots.rel - 128, voiced, asked, ok: slots.ok === 1 || (homing && voiced) });

        // The caroller sings while there is a hum, and the arms follow it up and down.
        const poses = {};
        for (const member of cast) {
          const arm = Math.max(0.1, Math.min(2.7, 1.2 + (member.slots.rel ? member.slots.rel - 128 : -6) * 0.18));
          poses[member.seat] = { mouth: member.slots.rel ? 0.8 : 0, armL: arm, armR: arm, bob: member.slots.rel ? Math.sin(time * 8 + member.seat) * 2 : 0 };
        }
        if (hold) return { say: "Hum one steady note: that is home", poses };
        const press = performs && !voice;
        if (homing) {
          sign(surface, layer, { text: "HUM…", colour: INK, loud: Boolean(mine) && !voiced, time });
          if (!mine) return { say: "They hum their home note", poses };
          return press ? { key: "act", say: "Hold to hum your home note", now: !voiced, poses } : { say: "Hum one steady note and hold it", now: !voiced, poses };
        }
        if (!at) {
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "The carol is over", poses };
        }
        const due = Boolean(mine) && slots.ok !== 1;
        sign(surface, layer, { text: asked > 0 ? "HIGH ▲" : asked < 0 ? "LOW ▼" : "HOME", colour: COLOUR[asked], loud: due, time });
        if (!mine) return { say: `They hum ${WORD[asked].toLowerCase()}`, poses };
        if (press) return asked === 0 ? { key: "act", say: "Hold to hum your home note", now: due, poses } : { say: `Hold ${asked > 0 ? up : down} for a ${WORD[asked].toLowerCase()} note`, now: due, poses };
        return { say: asked > 0 ? "Slide your hum up: HIGH" : asked < 0 ? "Slide your hum down: LOW" : "Back to your HOME note", now: due, poses };
      },
      unmount() { removeEventListener("keydown", onKey); removeEventListener("keyup", onKey); },
    };
  },
};
