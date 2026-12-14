// Sing or Dance, browser half: a lane for the voice above a lane for the body, each with its own live level.
import { DANCE, FREEZE, ON_AT, SING } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";
import { lamps, sign } from "../../kit/widgets.js";

const BACK = "rgba(8, 12, 28, 0.72)";
const X = 200;
const W = 400;
const H = 26;
const ROWS = [{ y: 72, bit: SING, label: "SING", slot: "level" }, { y: 104, bit: DANCE, label: "DANCE", slot: "motion" }];
const SIGN = ["FREEZE!", "SING!", "DANCE!", "BOTH!"];
const SAY = ["Freeze: no sound, no moving", "Sing, and stand still", "Dance, and keep quiet", "Sing and dance together!"];
const HOLD = ["Let go: freeze", "Hold to sing", "Hold to dance", "Hold to sing and dance"];
const RULE = "Top lane gold: sing. Bottom lane gold: dance.";

// One lane with its gold stretches, and beside it the level this player sends for it.
function band(surface, layer, row, { spec, lit, value }) {
  const colour = lit ? GOLD : INK;
  surface.box(layer, { x: X, y: row.y, w: W, h: H, radius: H / 2, colour: BACK });
  for (const part of spec.parts) {
    if (!(part.mix & row.bit)) continue;
    const from = X + (part.from / spec.total) * W;
    const w = Math.max(4, (part.len / spec.total) * W - 3);
    surface.box(layer, { x: from, y: row.y + 5, w, h: H - 10, radius: Math.min(8, w / 2), colour: GOLD, alpha: 0.85 });
  }
  surface.box(layer, { x: X, y: row.y, w: W, h: H, radius: H / 2, colour, stroke: 2, alpha: 0.7 });
  surface.text(layer, { x: X - 12, y: row.y + H / 2, value: row.label, size: 15, weight: 800, align: "right", baseline: "middle", colour, outline: OUTLINE });
  if (value === null) return;
  const high = value >= ON_AT;
  surface.box(layer, { x: 610, y: row.y + 3, w: 58, h: H - 6, radius: 6, colour: BACK });
  if (value > 8) surface.box(layer, { x: 612, y: row.y + 5, w: (value / 255) * 54, h: H - 10, radius: 4, colour: high ? GOLD : INK, alpha: high ? 1 : 0.55 });
  const line = 612 + (ON_AT / 255) * 54;
  surface.trail(layer, { x: line, y: row.y }, { x: line, y: row.y + H }, { colour: GOLD, width: 2 });
}

// A loud voice opens the mouth, a moving body dances.
function pose(level, motion, time) {
  if (motion < 0.25) return { mouth: Math.min(1, level * 1.6), armL: 0.25 + level * 0.5, armR: 0.25 + level * 0.5, bob: 0 };
  return {
    mouth: Math.min(1, level * 1.6),
    armL: 2.0 + Math.sin(time * 11) * 0.9 * motion,
    armR: 2.0 + Math.cos(time * 9) * 0.9 * motion,
    bob: Math.abs(Math.sin(time * 10)) * 12 * motion,
    walk: true,
  };
}

export default {
  id: "sing-or-dance",
  name: "Sing or Dance",
  hint: () => "Singing and dancing? Not both at once, surely.",
  how: "Sing while the top lane is gold, dance while the bottom lane is gold. The two lanes do not match!",
  button: "PERFORM",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) { io.sensors.open("level"); io.sensors.open("motion"); }
    let preview = null;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const mic = performs ? io.sensors.status("level") : "closed";
        const cam = performs ? io.sensors.status("motion") : "closed";
        const heard = mic === "ready" ? io.sensors.read("level") : {};
        const seen = cam === "ready" ? io.sensors.read("motion") : {};
        if (cam === "ready" && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        if (!hold && mic === "ready") io.signal("level", heard.level ?? 0);
        if (!hold && cam === "ready") io.signal("motion", seen.motion ?? 0);
        const blind = seen.picture === "none" || seen.picture === "dark" || seen.picture === "gone";
        const micOn = mic === "ready";
        const camOn = cam === "ready" && !blind;
        const off = [micOn ? "" : "microphone", camOn ? "" : "camera"].filter(Boolean);
        state.set(!performs ? ""
          : mic === "opening" || cam === "opening" ? "Allow the microphone and the camera when the browser asks…"
            : off.length === 0 ? "Your microphone and camera are on. Nothing leaves this device but how loud you are and how much you move."
              : `Your ${off.join(" and ")} ${off.length > 1 ? "are" : "is"} off, so ${io.touch ? "the round button" : "Space"} stands in: hold it to do what the sign says, let go to freeze.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const mix = hold ? FREEZE : shared.mix;
        const shown = mine ?? cast[0];
        for (const row of ROWS) band(surface, layer, row, { spec: io.spec, lit: (mix & row.bit) !== 0, value: shown ? shown.slots[row.slot] : null });
        if (shown) surface.text(layer, { x: 639, y: 134, value: mine ? "you" : shown.name ?? "", size: 12, weight: 700, align: "center", baseline: "top", colour: INK, outline: OUTLINE });
        const at = X + (hold ? 0 : Math.min(1, shared.cursor / io.spec.total)) * W;
        surface.trail(layer, { x: at, y: 66 }, { x: at, y: 136 }, { colour: INK, width: 4 });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.level >= ON_AT || member.slots.motion >= ON_AT });

        const poses = {};
        for (const member of cast) poses[member.seat] = pose(member.slots.level / 255, member.slots.motion / 255, time + member.seat);
        if (hold || shared.cursor < io.spec.parts[0].len) {
          if (!hold) sign(surface, layer, { text: "READY…", colour: INK });
          return { say: RULE, poses };
        }
        const acting = mix !== FREEZE;
        sign(surface, layer, { text: SIGN[mix], colour: acting ? GOLD : INK, loud: acting, time });
        if (!mine) return { say: SAY[mix], poses };
        const stands = (mix & SING && !micOn) || (mix & DANCE && !camOn);
        if (stands) return { key: "act", say: HOLD[mix], now: true, poses };
        return { say: acting || off.length === 0 ? SAY[mix] : HOLD[mix], now: acting, poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
