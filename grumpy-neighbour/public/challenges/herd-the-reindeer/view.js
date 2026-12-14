// Herd the Reindeer, browser half: reindeer stand on the lane, the camera's top band is where you wave.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WOOD } from "../../art/theme.js";
import { LANE, cursor, lane, laneX, sign } from "../../kit/widgets.js";

const MIN_AMT = 40;
const mid = LANE.y + LANE.h / 2;

// The top row of the camera's twelve zones as where the motion is along it (0 to 255) and how much.
function topBand(zones) {
  const row = zones.slice(0, 4);
  const sum = row.reduce((total, z) => total + z, 0);
  const amt = Math.max(0, ...row);
  if (!sum) return { x: 0, amt: 0 };
  const centre = row.reduce((total, z, i) => total + (z * (i + 0.5)) / 4, 0) / sum;
  return { x: Math.round(Math.max(0, Math.min(1, (centre - 0.125) / 0.75)) * 255), amt };
}

function deer(surface, layer, { x, y, hue, away }) {
  const body = `hsl(${(hue % 40) + 20} 45% 42%)`;
  const face = away ? -1 : 1;
  surface.box(layer, { x: x - 15, y: y - 8, w: 30, h: 15, radius: 7, colour: body });
  for (const dx of [-9, 8]) surface.trail(layer, { x: x + dx, y: y + 5 }, { x: x + dx, y: y + 14 }, { colour: WOOD, width: 3 });
  surface.disc(layer, { x: x + face * 14, y: y - 11, r: 6, colour: body });
  surface.disc(layer, { x: x + face * 19, y: y - 10, r: 2.5, colour: "#c0392b" });
  for (const dx of [8, 14]) surface.trail(layer, { x: x + face * dx, y: y - 16 }, { x: x + face * (dx + 2), y: y - 25 }, { colour: INK, width: 2 });
}

export default {
  id: "herd-the-reindeer",
  name: "Herd the Reindeer",
  hint: () => "My reindeer are out again. Round them up.",
  how: "Wave just behind a reindeer to walk it along to the stable. Wave past it and it turns back.",
  button: "WAVE",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    const spec = io.spec;
    const pad = el("div", "herd-pad");
    pad.hidden = true;
    let tapped = null;
    let pressed = -1;
    let until = 0;
    let last = 0;
    for (let cell = 0; cell < spec.cells; cell += 1) {
      const key = el("button", "herd-pad-key", String(cell + 1));
      key.type = "button";
      key.addEventListener("pointerdown", (event) => { event.preventDefault(); pressed = cell; tapped = cell; });
      for (const name of ["pointerup", "pointerleave", "pointercancel"]) key.addEventListener(name, () => { if (pressed === cell) pressed = -1; });
      pad.append(key);
    }
    sheet(new URL("./style.css", import.meta.url));
    io.panel.replaceChildren(state.node, tally.node, pad);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    const shown = spec.starts.map((cell) => cell);
    const cellAt = (cell) => laneX((cell + 0.5) / spec.cells);
    let preview = null;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const ready = status === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        let sent = { x: 0, amt: 0 };
        if (ready) {
          sent = topBand(got.zones ?? []);
          if (!preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        }
        const blind = got.picture === "none" || got.picture === "dark" || got.picture === "gone";
        const stand = performs && status !== "opening" && (!ready || blind);
        if (stand) {
          if (tapped !== null) { last = tapped; until = time + 0.4; tapped = null; }
          if (pressed >= 0) { last = pressed; until = time + 0.4; }
          if (time < until) sent = { x: Math.round(((last + 0.5) * 256) / spec.cells), amt: 200 };
        }
        if ((ready || stand) && !hold) { io.signal("x", sent.x); io.signal("amt", sent.amt); }
        pad.hidden = !stand;
        const pick = `tap the number just behind a reindeer to nudge it.`;
        state.set(!performs ? ""
          : blind ? `Your camera shows no picture, so ${pick}`
          : ready ? "Your camera is on. Wave in the top third of your picture. Nothing leaves this device but where you wave."
            : status === "opening" ? "Allow the camera when the browser asks…" : `Your camera is off, so ${pick}`);
        tally.set(count(cast, mine, () => `${shared.stabled}/${spec.starts.length}`));

        lane(surface, layer, { label: "ROW", colour: INK });
        if (stand) for (let cell = 0; cell < spec.cells; cell += 1) surface.text(layer, { x: cellAt(cell), y: LANE.y - 12, value: String(cell + 1), size: 13, weight: 800, align: "center", baseline: "middle", colour: GOLD });
        const home = cellAt(spec.stable);
        surface.box(layer, { x: home - 24, y: LANE.y + 3, w: 48, h: LANE.h - 6, radius: 8, colour: WOOD, alpha: 0.9 });
        surface.box(layer, { x: home - 24, y: LANE.y + 3, w: 48, h: LANE.h - 6, radius: 8, colour: GOLD, stroke: 2 });
        surface.text(layer, { x: home, y: LANE.y + LANE.h + 12, value: "STABLE", size: 13, weight: 800, align: "center", baseline: "middle", colour: GOLD });

        const waving = !hold && ((mine ?? cast[0])?.slots.amt ?? 0) >= MIN_AMT;
        if (waving) cursor(surface, layer, { at: (mine ?? cast[0]).slots.x / 255, colour: GOLD });
        let inside = 0;
        spec.starts.forEach((start, i) => {
          const value = hold ? start * 2 : shared[`r${i}`];
          const cell = value >> 1;
          const done = value & 1;
          shown[i] += (cell - shown[i]) * Math.min(1, dt * 12);
          const x = done ? home - 8 + inside++ * 8 : laneX((shown[i] + 0.5) / spec.cells);
          deer(surface, layer, { x, y: mid + 3, hue: spec.hues[i], away: spec.stable < cell });
        });

        const poses = {};
        for (const member of cast) {
          const wave = member.slots.amt >= MIN_AMT ? Math.sin((time + member.seat) * 12) * 0.4 : 0;
          poses[member.seat] = { armR: member.slots.amt >= MIN_AMT ? -2.4 + wave : 0.2 };
        }
        if (hold) return { say: "Wave just behind a reindeer to walk it to the stable", poses };
        const home_ = shared.stabled >= spec.starts.length;
        sign(surface, layer, { text: home_ ? "ALL HOME!" : mine ? "WAVE BEHIND!" : "HERDING", colour: GOLD, loud: !home_ && Boolean(mine) && !waving, time });
        return { say: stand ? "Tap the number just behind a reindeer to push it toward the stable" : "Wave just behind a reindeer to push it toward the stable", poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
