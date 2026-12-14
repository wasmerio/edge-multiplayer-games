// Frosty Window, browser half: a grid of frosted panes over the camera picture, melted by rubbing them.
import { live, tally as count } from "../../kit/panel.js";
import { DUSK, GOLD, INK, PINE, WARM } from "../../art/theme.js";
import { lane, stretch } from "../../kit/widgets.js";
import { PANES, wiperAt } from "./rules.js";

const GRID = { x: 250, y: 140, cols: 4, w: 75, h: 54 };
const MOVING = 40;
const has = (mask, pane) => ((mask >> pane) & 1) === 1;

export default {
  id: "frosty-window",
  name: "Frosty Window",
  hint: () => "I cannot see out of my own window!",
  how: "Wipe the frosted panes clear with your hands in front of the camera. Without a camera, hold the button on the lit pane.",
  button: "RUB",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    let preview = null;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const got = status === "ready" ? io.sensors.read("motion") : {};
        const zones = got.zones ?? [];
        const blind = status !== "ready" || !zones.length || got.picture === "none" || got.picture === "dark" || got.picture === "gone";
        if (status === "ready" && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        if (performs && !hold) {
          const moving = zones.reduce((mask, level, pane) => (level >= MOVING ? mask | (1 << pane) : mask), 0);
          io.signal("lo", moving & 255);
          io.signal("hi", moving >> 8);
        }
        state.set(!performs ? "" : !blind ? "Your camera is on. Only which panes move leaves this device."
          : status === "opening" ? "Allow the camera when the browser asks…"
            : `No camera picture, so ${io.touch ? "the round button" : "Space"} rubs the lit pane: hold it there.`);

        const shown = mine ?? cast[0];
        const melted = shown ? shown.slots.lo | (shown.slots.hi << 8) : 0;
        const spec = io.spec;
        const wiper = !hold && blind && performs ? wiperAt(spec, shared.cursor) : null;
        const rubbed = shown && !hold && shown.slots.rub > 0 ? shown.slots.rub - 1 : -1;
        const cleared = Array.from({ length: PANES }, (_, pane) => pane).filter((pane) => has(spec.frost, pane) && !has(spec.flowers, pane) && has(melted, pane)).length;
        tally.set(count(cast, mine, () => `${cleared}/${spec.targets}`));

        lane(surface, layer, { label: "FROST", colour: GOLD });
        if (cleared > 0) stretch(surface, layer, { from: 0, to: cleared / spec.targets, colour: GOLD });
        for (let pane = 0; pane < PANES; pane++) {
          const x = GRID.x + (pane % GRID.cols) * GRID.w;
          const y = GRID.y + Math.floor(pane / GRID.cols) * GRID.h;
          const frozen = has(spec.frost, pane) && !has(melted, pane);
          const box = { x: x + 2, y: y + 2, w: GRID.w - 4, h: GRID.h - 4, radius: 8 };
          surface.box(layer, { ...box, colour: DUSK, alpha: 0.5 });
          if (frozen) surface.box(layer, { ...box, colour: INK, alpha: pane === rubbed ? 0.55 - shown.slots.part / 600 : 0.85 });
          else if (has(spec.frost, pane)) surface.box(layer, { ...box, colour: has(spec.flowers, pane) ? WARM : PINE, alpha: 0.25 });
          if (frozen && has(spec.flowers, pane)) surface.text(layer, { x: x + GRID.w / 2, y: y + GRID.h / 2, value: "❄", size: 30, weight: 800, align: "center", baseline: "middle", colour: "#7fa6d8" });
          surface.box(layer, { ...box, colour: INK, stroke: 2, alpha: 0.4 });
          if (wiper?.pane === pane && frozen) surface.box(layer, { ...box, colour: GOLD, stroke: 4 + Math.sin(time * 10), alpha: 1 });
        }
        const poses = {};
        for (const member of cast) {
          const busy = member.slots.rub > 0 ? 1 : 0;
          poses[member.seat] = { armL: busy * (Math.sin(time * 9) * 0.8 - 0.8), armR: busy * (Math.sin(time * 9 + 2) * 0.8 - 0.8) };
        }
        const say = spec.flowers ? "Rub the plain panes clear, but leave the snowflake panes frosted" : "Rub the frosted panes with your hands to melt them";
        if (hold || !mine) return { say, poses };
        return blind ? { key: "act", say, now: Boolean(wiper), poses } : { say, poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
