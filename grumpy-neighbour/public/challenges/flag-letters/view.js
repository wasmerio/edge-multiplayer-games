// Flag Letters, browser half: the word on the lane, a pose under each letter, the chart of all eight in the panel.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE } from "../../art/theme.js";
import { lane, laneX, ring, sign } from "../../kit/widgets.js";
import { HOLD, POSES } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const SIGNALS =["tl", "tr", "bl", "br"];
// The stand-in for a camera that shows nothing: one pad and one key per corner, in the order of the signals.
const PADS = [{ key: "q", text: "↖ Q" }, { key: "p", text: "P ↗" }, { key: "z", text: "↙ Z" }, { key: "m", text: "M ↘" }];
const LEFT = ["·", "↙", "↖"];
const RIGHT = ["·", "↘", "↗"];
const PLACE = ["down", "low", "high"];
const ARM = [0.25, 1.4, 2.6];
const REACH = [[3, 14], [14, 7], [12, -12]];

// A little signaller seen from the front: its left arm is the left of the player's mirrored picture.
function figure(surface, layer, { x, y, pose, colour }) {
  surface.disc(layer, { x, y: y - 10, r: 5, colour });
  surface.trail(layer, { x, y: y - 4 }, { x, y: y + 14 }, { colour, width: 3 });
  pose.forEach((place, k) => {
    const hand = { x: x + (k ? 1 : -1) * REACH[place][0], y: y + REACH[place][1] };
    surface.trail(layer, { x, y }, hand, { colour, width: 3 });
    if (place) surface.disc(layer, { x: hand.x, y: hand.y, r: 3.5, colour: GOLD });
  });
}

export default {
  id: "flag-letters",
  name: "Flag Letters",
  hint: () => "I only read flag signals. An old sailor's habit.",
  how: "Each letter is a pose of two arms. Shake your hands in those places at the edges of your picture, then drop both hands.",
  button: "SIGNAL",

  mount(io) {
    const performs = io.role === "cast";
    const state = live("line sensor");
    const chart = el("ul", "flag-letters-chart");
    const cells = {};
    for (const [letter, [left, right]] of Object.entries(POSES)) {
      const cell = el("li");
      cell.append(el("b", "", letter), el("span", "", `${LEFT[left]}${RIGHT[right]}`));
      chart.append(cell);
      cells[letter] = cell;
    }
    const pads = el("div", "flag-letters-pads");
    const pressed = new Set();
    for (const pad of PADS) {
      const button = el("button", "quiet", pad.text);
      button.type = "button";
      button.addEventListener("pointerdown", () => pressed.add(pad.key));
      for (const type of ["pointerup", "pointerleave", "pointercancel"]) button.addEventListener(type, () => pressed.delete(pad.key));
      pads.append(button);
    }
    pads.hidden = true;
    io.panel.replaceChildren(state.node, chart, pads);
    const onKey = (event) => { const key = event.key.toLowerCase(); if (event.type === "keydown") pressed.add(key); else pressed.delete(key); };
    if (performs) {
      io.sensors.open("motion");
      window.addEventListener("keydown", onKey);
      window.addEventListener("keyup", onKey);
    }
    let preview = null;
    let levels = [0, 0, 0, 0];
    const word = [...io.spec.word];
    const drawn = io.spec.level <= 1;

    return {
      frame({ cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const got = status === "ready" ? io.sensors.read("motion") : {};
        const zones = got.zones ?? [];
        const seeing = zones.length >= 12 && (got.picture === "ok" || got.picture === "wait");
        if (status === "ready" && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        // A shaken hand flickers: each corner rises at once and falls over a third of a second.
        const raw = seeing ? [zones[0], zones[3], Math.max(zones[4], zones[8]), Math.max(zones[7], zones[11])] : PADS.map((pad) => (pressed.has(pad.key) ? 255 : 0));
        levels = levels.map((was, k) => Math.max(raw[k] || 0, was - 700 * dt));
        if (performs && !hold) SIGNALS.forEach((name, k) => io.signal(name, levels[k]));
        if (pads.hidden !== (!performs || seeing)) pads.hidden = !performs || seeing;
        state.set(!performs ? ""
          : seeing ? "Your camera is on. Shake a hand at the top corner for high, at the side below it for low."
            : status === "opening" ? "Allow the camera when the browser asks…"
              : io.touch ? "No camera: hold the pads."
                : "No camera: hold keys Q Z (left), P M (right).");

        const slots = (mine ?? cast[0])?.slots ?? { sent: 0, held: 0, armed: 0 };
        const sent = hold ? 0 : slots.sent;
        const armed = !hold && slots.armed === 1;
        lane(surface, layer, { label: "WORD", colour: GOLD });
        word.forEach((letter, i) => {
          const x = laneX((i + 0.5) / word.length);
          const colour = i < sent ? PINE : i === sent ? GOLD : INK;
          surface.text(layer, { x, y: 106, value: i < sent && io.spec.level === 3 ? "✓" : letter, size: i === sent ? 30 : 23, weight: 900, align: "center", baseline: "middle", colour, outline: OUTLINE });
          if (drawn) figure(surface, layer, { x, y: 162, pose: POSES[letter], colour });
          if (i !== sent || hold) return;
          ring(surface, layer, { x, y: drawn ? 164 : 105, r: drawn ? 27 : 19, part: armed ? 1 : slots.held / HOLD, colour: armed ? PINE : GOLD });
          if (drawn && (armed || slots.held > 0)) surface.text(layer, { x, y: 206, value: armed ? "DROP!" : "HOLD…", size: 17, weight: 900, align: "center", baseline: "middle", colour: armed ? PINE : GOLD, outline: OUTLINE });
        });

        // The pose the host reads is seen on the caroller.
        const poses = {};
        for (const member of cast) {
          const wave = Math.sin(time * 16 + member.seat) * 0.18;
          poses[member.seat] = { armL: ARM[member.slots.left] + (member.slots.left ? wave : 0), armR: ARM[member.slots.right] - (member.slots.right ? wave : 0) };
        }
        const letter = word[sent];
        for (const [name, cell] of Object.entries(cells)) cell.toggleAttribute("data-now", name === letter);
        if (!letter) {
          sign(surface, layer, { text: "SENT!", colour: GOLD });
          return { say: "The whole word is sent", poses };
        }
        if (!drawn) sign(surface, layer, { text: armed ? "DROP!" : letter, colour: armed ? PINE : GOLD, loud: armed && Boolean(mine), time });
        if (hold) return { say: "Signal each letter with your two arms", poses };
        if (!mine) return { say: "They signal the word with their arms", poses };
        if (armed) return { say: "Got it: drop both hands", now: true, poses };
        const [left, right] = POSES[letter];
        if (!drawn) return { say: `Find ${letter} in the chart and shake your hands there`, poses };
        return { say: `${letter}: shake left hand ${PLACE[left]}, right hand ${PLACE[right]}`, poses };
      },
      unmount() {
        preview?.remove();
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("keyup", onKey);
      },
    };
  },
};
