// Lantern Search, browser half: the dark garden on the board, a pad in the panel that moves this player's lantern.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { DARK, GOLD, INK, OUTLINE, SNOW, WARM } from "../../art/theme.js";
import { ring } from "../../kit/widgets.js";
import { GARDEN, REST, toGarden } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const BOX = { x: 232, y: 74, unit: 2 };
const TILE = { w: 11, h: 10 };
const FINGER_LIFT = 26;
const MITTEN = "#e84a5f";
const MISS = "#ff8a5c";
const px = (gx) => BOX.x + gx * BOX.unit;
const py = (gy) => BOX.y + gy * BOX.unit;

function mitten(surface, layer, x, y, colour) {
  surface.box(layer, { x: x - 6, y: y - 10, w: 12, h: 15, radius: 6, colour });
  surface.disc(layer, { x: x - 7, y: y - 1, r: 3.5, colour });
  surface.box(layer, { x: x - 6, y: y + 4, w: 12, h: 5, radius: 2, colour: INK });
}

export default {
  id: "lantern-search",
  name: "Lantern Search",
  hint: () => "My mittens are somewhere out in that garden. Bring a light.",
  how: "The garden is dark. Slide your lantern over the snow on the pad and hold it still on a mitten to pick it up.",
  button: "SEARCH",

  mount(io) {
    const { spec } = io;
    const performs = io.role === "cast";
    const local = { x: 0, y: 0 };
    const tally = live("line tally");
    const pad = el("div", "lantern-search-pad");
    const light = el("span", "lantern-search-light");
    light.style.width = `${(spec.light * 200) / GARDEN.w}%`;
    const dots = spec.items.map((item) => {
      const dot = el("span", "lantern-search-item");
      dot.style.left = `${(item.x * 100) / GARDEN.w}%`;
      dot.style.top = `${(item.y * 100) / GARDEN.h}%`;
      return dot;
    });
    pad.append(el("span", "lantern-search-label", io.touch ? "Slide your finger here" : "Move your pointer here"), light, ...dots);
    const point = (event) => {
      const rect = pad.getBoundingClientRect();
      const lift = event.pointerType === "touch" ? FINGER_LIFT : 0;
      const part = (value) => Math.max(0, Math.min(1, value));
      local.x = 1 + Math.round(part((event.clientX - rect.left) / rect.width) * 254);
      local.y = 1 + Math.round(part((event.clientY - lift - rect.top) / rect.height) * 254);
      light.style.left = `${((local.x - 1) * 100) / 254}%`;
      light.style.top = `${((local.y - 1) * 100) / 254}%`;
      pad.dataset.lit = "1";
    };
    pad.addEventListener("pointerdown", (event) => { pad.setPointerCapture?.(event.pointerId); point(event); });
    pad.addEventListener("pointermove", point);
    io.panel.replaceChildren(...(performs ? [pad, tally.node] : [tally.node]));

    return {
      frame({ shared, cast, mine, surface, layer, hold }) {
        if (performs && !hold) { io.signal("x", local.x); io.signal("y", local.y); }
        const lights = hold ? [] : cast.map((member) => {
          const at = member === mine && local.x ? local : member.slots;
          return at.x && at.y ? { member, x: toGarden(at.x, GARDEN.w), y: toGarden(at.y, GARDEN.h) } : null;
        }).filter(Boolean);
        const near = (x, y) => lights.reduce((least, each) => Math.min(least, Math.hypot(each.x - x, each.y - y)), Infinity);
        const states = spec.items.map((item, i) => {
          if ((shared.mask >> i) & 1) return item.coal ? "burnt" : "found";
          const gap = near(item.x, item.y);
          if (gap > spec.light) return "hidden";
          return item.coal && gap <= spec.reach * 1.6 ? "coal" : "seen";
        });
        dots.forEach((dot, i) => { if (dot.dataset.state !== states[i]) dot.dataset.state = states[i]; });
        tally.set(`Mittens ${shared.found}/${spec.mittens} · ${count(cast, mine, (member) => String(member.slots.found))}`);

        surface.box(layer, { x: BOX.x, y: BOX.y, w: GARDEN.w * BOX.unit, h: GARDEN.h * BOX.unit, radius: 6, colour: "rgba(6, 10, 24, 0.9)" });
        for (let gx = 0; gx < GARDEN.w; gx += TILE.w) for (let gy = 0; gy < GARDEN.h; gy += TILE.h) {
          const gap = near(gx + TILE.w / 2, gy + TILE.h / 2);
          if (gap < spec.light) surface.box(layer, { x: px(gx), y: py(gy), w: TILE.w * BOX.unit, h: TILE.h * BOX.unit, colour: SNOW, alpha: 0.1 + 0.45 * (1 - gap / spec.light) });
        }
        surface.box(layer, { x: BOX.x, y: BOX.y, w: GARDEN.w * BOX.unit, h: GARDEN.h * BOX.unit, radius: 6, colour: INK, stroke: 2, alpha: 0.7 });
        spec.items.forEach((item, i) => {
          const x = px(item.x);
          const y = py(item.y);
          if (states[i] === "seen") mitten(surface, layer, x, y, MITTEN);
          else if (states[i] === "found") mitten(surface, layer, x, y, GOLD);
          else if (states[i] !== "hidden") {
            surface.disc(layer, { x, y, r: 8, colour: DARK });
            surface.disc(layer, { x, y, r: 8, colour: states[i] === "burnt" ? MISS : INK, stroke: 2, alpha: 0.8 });
          }
        });
        const poses = {};
        for (const each of lights) {
          const x = px(each.x);
          const y = py(each.y);
          surface.disc(layer, { x, y, r: each.member === mine ? 7 : 5, colour: each.member.colour, glow: { colour: WARM, blur: 14 } });
          surface.disc(layer, { x, y, r: each.member === mine ? 9 : 7, colour: INK, stroke: 2 });
          if (each.member.slots.rest > 0) ring(surface, layer, { x, y, r: 14, part: each.member.slots.rest / REST });
          poses[each.member.seat] = { armR: 1.2 + (each.x / GARDEN.w) * 1.3 };
        }
        const left = spec.mittens - shared.found;
        surface.text(layer, { x: BOX.x + 10, y: BOX.y + 8, value: `MITTENS ${shared.found}/${spec.mittens}`, size: 14, weight: 800, baseline: "top", colour: GOLD, outline: OUTLINE });

        if (hold) return { say: "Mittens hide in the dark garden" };
        if (!performs) return { say: "They search the dark garden for mittens", poses };
        if (!left) return { say: "Every mitten is found", poses };
        if (!local.x && !(mine?.slots.x > 0)) return { say: io.touch ? "Slide your finger on the pad below" : "Move your pointer over the pad below", now: true, poses };
        if (mine?.slots.rest > 0) return { say: "Hold still to pick it up", now: true, poses };
        return { say: spec.level === 3 ? `Find ${left} more, but leave the coal` : `Sweep the dark: ${left} ${left === 1 ? "mitten" : "mittens"} left`, poses };
      },
      unmount() { io.panel.replaceChildren(); },
    };
  },
};
