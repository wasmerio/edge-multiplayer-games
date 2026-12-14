// Window Waves, browser half: arrows scroll to a line on the lane; the camera picture's two halves and top third are the windows.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE, PINE, WARM } from "../../art/theme.js";
import { LANE, cursor, lamps, lane, laneX, sign, stretch } from "../../kit/widgets.js";
import { KIND } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const SPAN = 150;
const LINE = 0.2;
const ZONES = ["left", "right", "top"];
const GLYPH = ["◀", "▶", "◀ ▶", "▲", "■"];
const WORD = ["LEFT", "RIGHT", "BOTH", "UP", "FREEZE"];
const WAVE = ["Wave on the left of your picture", "Wave on the right of your picture", "Wave on both sides at once", "Wave with your hands up high", "Freeze: hold still"];
const HOLD = ["Hold the Left pad", "Hold the Right pad", "Hold Left and Right together", "Hold the Up pad", "Freeze: let go of the pads"];
const PADS = [["left", "◀ Left", "a"], ["top", "▲ Up", "w"], ["right", "Right ▶", "d"]];
const mean = (list) => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);

// Motion per window from the camera's grid, and whether the whole picture moves alike (a hand-held phone).
function windows(got) {
  const grid = got.zones?.length === 12 ? got.zones : null;
  const raw = {
    left: got.left ?? (grid ? mean(grid.filter((_, i) => i % 4 < 2)) : 0),
    right: got.right ?? (grid ? mean(grid.filter((_, i) => i % 4 >= 2)) : 0),
    top: grid ? mean(grid.slice(0, 4).sort((a, b) => b - a).slice(0, 2)) : got.top ?? 0,
  };
  const all = grid ?? [raw.left, raw.right, got.top ?? 0, got.bottom ?? 0];
  const most = Math.max(...all);
  return { raw, zoned: Boolean(grid) || got.left !== undefined, shake: most >= 90 && Math.min(...all) >= most * 0.6 };
}

// The three windows as the camera sees them: lit where the performer moves, faint where the arrow asks.
function pane(surface, layer, bits, kind) {
  const x = 604;
  const y = 150;
  const cell = (cx, cy, w, h, on, asked) => surface.box(layer, { x: cx, y: cy, w, h, radius: 4, colour: on ? GOLD : INK, alpha: on ? 1 : asked ? 0.5 : 0.16 });
  surface.box(layer, { x, y, w: 60, h: 48, radius: 7, colour: "rgba(8, 12, 28, 0.72)" });
  cell(x + 3, y + 3, 54, 12, bits & 4, kind === KIND.UP);
  cell(x + 3, y + 18, 25, 27, bits & 1, kind === KIND.LEFT || kind === KIND.BOTH);
  cell(x + 32, y + 18, 25, 27, bits & 2, kind === KIND.RIGHT || kind === KIND.BOTH);
}

export default {
  id: "window-waves",
  name: "Window Waves",
  hint: () => "Wave at the left window. No, my left.",
  how: "Arrows scroll to the line. Wave on that side of your camera picture while the arrow crosses it. Up means hands high.",
  button: "WAVE",

  mount(io) {
    const performs = io.role === "cast";
    const state = live("line sensor");
    const tally = live("line tally");
    const view = el("div", "window-waves-view");
    const frames = Object.fromEntries(ZONES.map((name) => {
      const node = el("div", "window-waves-zone");
      node.dataset.zone = name;
      view.append(node);
      return [name, node];
    }));
    const pads = el("div", "window-waves-pads");
    pads.hidden = true;
    const held = { left: false, right: false, top: false };
    const keys = {};
    for (const [name, text, key] of PADS) {
      const pad = el("button", "window-waves-pad", io.touch ? text : `${text} · ${key.toUpperCase()}`);
      pad.type = "button";
      keys[key] = name;
      const set = (on) => () => { held[name] = on; pad.dataset.on = on ? "1" : "0"; };
      pad.addEventListener("pointerdown", set(true));
      for (const type of ["pointerup", "pointerleave", "pointercancel"]) pad.addEventListener(type, set(false));
      pads.append(pad);
    }
    const onKey = (event) => { const name = keys[event.key?.toLowerCase()]; if (name) held[name] = event.type === "keydown"; };
    io.panel.replaceChildren(pads, state.node, tally.node);
    if (performs) {
      io.sensors.open("motion");
      document.addEventListener("keydown", onKey);
      document.addEventListener("keyup", onKey);
    }
    const base = { left: 0, right: 0, top: 0 };
    // Each window less its resting level: the rest follows a fall at once and a rise slowly.
    const above = (name, value) => { base[name] += (value - base[name]) * (value < base[name] ? 0.3 : 0.002); return Math.max(0, value - base[name]); };

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const got = status === "ready" ? io.sensors.read("motion") : {};
        const seen = windows(got);
        const camera = status === "ready" && seen.zoned && (got.picture === "ok" || got.picture === "wait");
        if (camera && !view.isConnected) {
          const preview = io.sensors.element("motion");
          if (preview) { view.prepend(preview); io.panel.prepend(view); }
        }
        const shaky = camera && seen.shake;
        for (const name of ZONES) {
          const value = held[name] ? 255 : camera ? above(name, seen.raw[name]) : 0;
          if (performs && !hold) io.signal(name, value);
        }
        if (performs && !hold) io.signal("shake", shaky ? 255 : 0);
        if (pads.hidden !== (!performs || camera)) pads.hidden = !performs || camera;
        state.set(!performs ? ""
          : shaky ? "PROP UP YOUR PHONE: the whole picture is moving, so nothing counts."
            : camera ? "Your camera is on. Wave inside the outlined windows. Nothing leaves this device but four numbers."
              : status === "opening" ? "Allow the camera when the browser asks…"
                : `No camera picture: hold the pads instead${io.touch ? "" : " (keys A, W and D)"}.`);

        const total = io.spec.arrows.length;
        tally.set(count(cast, mine, (member) => `${member.slots.hits}/${total}`));
        const shown = mine ?? cast[0];
        const mask = shown ? shown.slots.lo | (shown.slots.hi << 8) : 0;
        const bits = shown?.slots.zone ?? 0;
        const tick = hold ? 0 : shared.cursor;
        const now = hold ? -1 : shared.now - 1;
        const arrow = io.spec.arrows[now];
        ZONES.forEach((name, k) => { const on = bits & (1 << k) ? "1" : "0"; if (frames[name].dataset.on !== on) frames[name].dataset.on = on; });

        lane(surface, layer, { label: "WAVE", colour: arrow ? GOLD : INK });
        io.spec.arrows.forEach((each, i) => {
          const from = Math.max(0, LINE + (each.at - tick) / SPAN);
          const to = Math.min(1, LINE + (each.at + each.len - tick) / SPAN);
          if (to - from < 0.03) return;
          const hit = (mask >> i) & 1;
          const past = tick >= each.at + each.len;
          stretch(surface, layer, { from, to, colour: hit ? GOLD : past ? INK : each.kind === KIND.FREEZE ? PINE : WARM, alpha: hit ? 1 : past ? 0.25 : i === now ? 0.9 : 0.5 });
          surface.text(layer, { x: laneX((from + to) / 2), y: LANE.y + LANE.h / 2, value: GLYPH[each.kind], size: 17, weight: 900, align: "center", baseline: "middle", colour: INK, outline: OUTLINE });
        });
        cursor(surface, layer, { at: LINE, colour: GOLD });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => (member.slots.zone & 7) !== 0 });
        if (shown) pane(surface, layer, bits, arrow?.kind);

        // A wave on a side lifts that arm of the caroller; hands high lifts both.
        const poses = {};
        for (const member of cast) {
          const zone = member.slots.zone;
          const swing = Math.sin((time + member.seat) * 14) * 0.4;
          const lift = zone & 4 ? 2.9 : 2.2;
          poses[member.seat] = { armL: zone & 5 ? lift + swing : 0.25, armR: zone & 6 ? lift - swing : 0.25, mouth: zone & 7 ? 0.5 : 0 };
        }
        if (hold) return { say: "When an arrow reaches the line, wave on the side it names", poses };
        if (mine && bits & 8) {
          sign(surface, layer, { text: "TOO SHAKY", colour: INK });
          return { say: "Prop up your phone: the whole picture moves", poses };
        }
        if (!arrow) {
          const next = io.spec.arrows.find((each) => each.at > tick);
          sign(surface, layer, { text: next ? "READY…" : "DONE!", colour: next ? INK : GOLD });
          return { say: next ? `Get ready: ${WORD[next.kind]} comes next` : "That was the last arrow", poses };
        }
        const due = !((mask >> now) & 1);
        sign(surface, layer, { text: WORD[arrow.kind], colour: arrow.kind === KIND.FREEZE ? PINE : GOLD, loud: due && Boolean(mine), time });
        if (!mine) return { say: "They wave where the arrow points", poses };
        return { say: (camera ? WAVE : HOLD)[arrow.kind], now: due, poses };
      },
      unmount() {
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("keyup", onKey);
        view.remove();
      },
    };
  },
};
