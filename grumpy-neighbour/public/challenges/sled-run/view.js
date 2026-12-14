// Sled Run, browser half: three tracks scroll towards the sled; drifts block two of them, a log all three.
import { JUMP, SHOUT, START } from "./rules.js";
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, SNOW } from "../../art/theme.js";
import { gauge, sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const HILL = { x: 200, y: 76, w: 400, row: 24, sled: 240 };
const BACK = "rgba(8, 12, 28, 0.72)";
const LOG = "#b07a45";
const MISS = "#ff8a5c";
const rowY = (track) => HILL.y + track * HILL.row + HILL.row / 2;

export default {
  id: "sled-run",
  name: "Sled Run",
  hint: () => "My hill is all drifts and logs. Steer. And shout when it matters.",
  how: "Steer your sled to the free track past each row of snowdrifts. Shout HUP just before a log to jump it.",
  button: "HUP",

  mount(io) {
    const performs = io.role === "cast";
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    let want = START;
    const steer = (by) => { want = Math.max(0, Math.min(2, want + by)); };
    const onKey = (event) => {
      const by = event.code === "ArrowUp" || event.code === "KeyW" ? -1 : event.code === "ArrowDown" || event.code === "KeyS" ? 1 : 0;
      if (!by) return;
      event.preventDefault();
      if (!event.repeat) steer(by);
    };
    if (performs) {
      io.sensors.open("level");
      window.addEventListener("keydown", onKey);
      const keys = el("div", "sled-run-keys");
      for (const [text, by] of [["▲ Up", -1], ["▼ Down", 1]]) {
        const key = el("button", "sled-run-key", text);
        key.type = "button";
        key.addEventListener("pointerdown", (event) => { event.preventDefault(); steer(by); });
        keys.append(key);
      }
      io.panel.prepend(keys);
    }
    const total = io.spec.obstacles.length;
    const px = (HILL.x + HILL.w - HILL.sled) / io.spec.ahead;
    let hits = 0;
    let flash = 0;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        if (performs && !hold) {
          io.signal("track", want + 1);
          if (ready) io.signal("level", io.sensors.read("level").level ?? 0);
        }
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but how loud it is."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, so ${io.touch ? "the round button" : "Space"} jumps for you.`);
        tally.set(count(cast, mine, (member) => `${member.slots.cleared}/${total}`));
        const shown = mine ?? cast[0];
        if (shown && shown.slots.hits !== hits) { hits = shown.slots.hits; flash = 0.35; }
        flash = Math.max(0, flash - dt);
        const cursor = hold ? 0 : shared.cursor;

        surface.box(layer, { x: HILL.x, y: HILL.y, w: HILL.w, h: HILL.row * 3, radius: 10, colour: BACK });
        for (const line of [1, 2]) surface.trail(layer, { x: HILL.x + 6, y: HILL.y + line * HILL.row }, { x: HILL.x + HILL.w - 6, y: HILL.y + line * HILL.row }, { colour: "rgba(244, 241, 232, 0.22)", width: 1 });
        for (const obstacle of io.spec.obstacles) {
          const ahead = obstacle.at - cursor;
          if (ahead < -5 || ahead > io.spec.ahead - 3) continue;
          const x = HILL.sled + ahead * px;
          const alpha = ahead < 0 ? 0.35 : 1;
          if (obstacle.kind === 1) surface.box(layer, { x: x - 5, y: HILL.y + 4, w: 10, h: HILL.row * 3 - 8, radius: 5, colour: LOG, alpha });
          else for (const track of [0, 1, 2]) if (track !== obstacle.free) surface.box(layer, { x: x - 9, y: rowY(track) - 9, w: 18, h: 18, radius: 8, colour: SNOW, alpha });
        }
        surface.box(layer, { x: HILL.x, y: HILL.y, w: HILL.w, h: HILL.row * 3, radius: 10, colour: INK, stroke: 2, alpha: 0.7 });
        surface.text(layer, { x: HILL.x - 12, y: rowY(1), value: "HILL", size: 17, weight: 800, align: "right", baseline: "middle", colour: INK, outline: { colour: BACK, width: 5 } });

        const poses = {};
        for (const member of cast) {
          const air = member.slots.air / JUMP;
          const lift = Math.sin(Math.PI * air) * 9;
          const me = member === shown;
          const y = rowY(member.slots.track);
          if (lift > 0) surface.box(layer, { x: HILL.sled - 10, y: y + 5, w: 20, h: 4, radius: 2, colour: "rgba(0, 0, 0, 0.5)" });
          surface.box(layer, {
            x: HILL.sled - 13, y: y - 7 - lift, w: 26, h: 14, radius: 5, colour: me && flash > 0 ? MISS : member.colour, alpha: me ? 1 : 0.6,
            glow: lift > 0 ? { colour: GOLD, blur: 12 } : undefined,
          });
          poses[member.seat] = { armL: air > 0 ? 2.6 : 0.5, armR: air > 0 ? 2.6 : 0.9, bob: lift * 1.6, mouth: member.slots.level >= SHOUT ? 1 : 0 };
        }
        if (shown) gauge(surface, layer, { value: shown.slots.level / 255, line: SHOUT / 255, label: mine ? "you" : "" });

        if (hold) return { say: "Steer to the gap in each row of drifts, jump every log", poses };
        const next = io.spec.obstacles[shared.next];
        if (!next || !shown) {
          sign(surface, layer, { text: "DOWN THE HILL!", colour: GOLD });
          return { say: "That was the whole hill", poses };
        }
        if (next.kind === 1) {
          const due = next.at - cursor <= io.spec.jump - 4 && shown.slots.air === 0;
          sign(surface, layer, { text: due || shown.slots.air > 0 ? "HUP!" : "LOG AHEAD", colour: GOLD, loud: due && Boolean(mine), time });
          if (!mine) return { say: "They jump the log", poses };
          if (ready) return { say: "Shout HUP just before the log", now: due, poses };
          return { key: "act", say: "Jump just before the log", now: due, poses };
        }
        const off = next.free - shown.slots.track;
        sign(surface, layer, { text: off === 0 ? "STAY" : off < 0 ? "▲ UP" : "▼ DOWN", colour: off === 0 ? INK : GOLD, loud: off !== 0 && Boolean(mine), time });
        if (!mine) return { say: "They steer to the free track", poses };
        if (off === 0) return { say: "Stay on this track", poses };
        return { say: `Steer ${off < 0 ? "up" : "down"} with the ${io.touch ? "arrows below" : "arrow keys"}`, now: true, poses };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
