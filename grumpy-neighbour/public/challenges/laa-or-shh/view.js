// Laa or Shh, browser half: a scrolling lane of LAAA and SHHH stretches, one big word, and a gauge in the colour of what is heard.
import { KIND, LAA, LOUD_AT, QUIET, SHH } from "./rules.js";
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { LANE, cursor, gauge, lane, laneX, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const HISS = "#8fd3ff";
const DARK = "rgba(8, 12, 28, 0.95)";
const WORD = { [LAA]: "LAAA", [SHH]: "SHHH" };
const COLOUR = { [LAA]: GOLD, [SHH]: HISS };
const HEARD = ["quiet", "LAAA", "SHHH", "?"];
const KEYS = { KeyL: LAA, KeyH: SHH };
// How many ticks of the round the lane shows at once, and how far behind the line it starts.
const SEEN = 240;
const BEHIND = 60;

export default {
  id: "laa-or-shh",
  name: "Laa or Shh",
  hint: () => "Sing when it says sing, shush when it says shush. No mixing them up.",
  how: "Sing a long LAAA on a gold stretch, hiss a loud SHHH on a blue one, and keep quiet in between.",
  button: "SING",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    const pads = el("div", "laa-or-shh-pads");
    const performs = io.role === "cast";
    let held = QUIET;
    for (const kind of [LAA, SHH]) {
      const pad = el("button", `laa-or-shh-pad ${kind === LAA ? "laa-or-shh-laa" : "laa-or-shh-shh"}`, io.touch ? WORD[kind] : `${WORD[kind]} (${kind === LAA ? "L" : "H"})`);
      pad.type = "button";
      pad.addEventListener("pointerdown", () => { held = kind; });
      for (const name of ["pointerup", "pointerleave", "pointercancel"]) pad.addEventListener(name, () => { if (held === kind) held = QUIET; });
      pads.append(pad);
    }
    pads.hidden = true;
    io.panel.replaceChildren(state.node, pads, tally.node);
    const down = (event) => { if (KEYS[event.code]) held = KEYS[event.code]; };
    const up = (event) => { if (KEYS[event.code] === held) held = QUIET; };
    if (performs) {
      io.sensors.open("level");
      addEventListener("keydown", down);
      addEventListener("keyup", up);
    }
    const recent = [];

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        if (performs && !hold) {
          let level = 0;
          let kind = QUIET;
          if (ready) {
            const got = io.sensors.read("level");
            const voiced = got.voiced ?? (got.pitch ? 1 : 0);
            recent.push({ raw: got.raw ?? got.level ?? 0, kind: voiced ? LAA : (got.hiss ?? 0) ? SHH : QUIET });
            if (recent.length > 5) recent.shift();
            level = recent.reduce((sum, one) => sum + one.raw, 0) / recent.length;
            const laa = recent.filter((one) => one.kind === LAA).length;
            const shh = recent.filter((one) => one.kind === SHH).length;
            kind = laa + shh === 0 ? QUIET : laa >= shh ? LAA : SHH;
          } else if (held) { level = 220; kind = held; }
          io.signal("level", level);
          io.signal("kind", KIND[kind] ?? 0);
        }
        if (pads.hidden !== (!performs || ready)) pads.hidden = !performs || ready;
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but how loud it is and whether it sings or hisses."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, so hold ${io.touch ? "a button here" : "L or H"} in its place: LAAA or SHHH.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const total = io.spec.total;
        const seen = Math.min(SEEN, total);
        const at = hold ? 0 : shared.cursor;
        const from = Math.max(0, Math.min(total - seen, at - BEHIND));
        const want = hold ? QUIET : shared.want;
        lane(surface, layer, { label: WORD[want] ?? "QUIET", colour: COLOUR[want] ?? INK });
        for (const part of io.spec.parts) {
          const a = (part.from - from) / seen;
          const b = (part.from + part.len - from) / seen;
          if (part.kind === QUIET || b <= 0 || a >= 1) continue;
          stretch(surface, layer, { from: a, to: b, colour: COLOUR[part.kind], alpha: 0.9 });
          if (laneX(b) - laneX(a) >= 44) surface.text(layer, { x: (laneX(a) + laneX(b)) / 2 - 1, y: LANE.y + LANE.h / 2 + 1, value: WORD[part.kind], size: 13, weight: 900, align: "center", baseline: "middle", colour: DARK });
        }
        cursor(surface, layer, { at: (at - from) / seen });
        const shown = mine ?? cast[0];
        const call = shown?.slots.call ?? QUIET;
        if (shown) gauge(surface, layer, { value: shown.slots.level / 255, line: LOUD_AT / 255, colour: COLOUR[call] ?? INK, label: HEARD[call] ?? "" });

        // A singer throws both arms up; a shusher lifts a finger to the lips.
        const poses = {};
        for (const member of cast) {
          const does = member.slots.call;
          poses[member.seat] = does === LAA ? { armL: 2.5, armR: 2.5, mouth: 1, bob: Math.sin((time + member.seat) * 9) * 3 }
            : does === SHH ? { armL: 0.25, armR: 2, mouth: 0.3, bob: 0 } : { mouth: 0 };
        }
        const rule = "Sing LAAA on gold, hiss SHHH on blue, keep quiet in between";
        if (hold || shared.cursor < io.spec.parts[0].len) {
          if (!hold) sign(surface, layer, { text: "READY…", colour: INK });
          return { say: rule, poses };
        }
        const mic = ready || !mine;
        if (want === QUIET) {
          sign(surface, layer, { text: "QUIET", colour: INK });
          return { say: mine ? "Keep quiet" : "They keep quiet", poses };
        }
        sign(surface, layer, { text: `${WORD[want]}!`, colour: COLOUR[want], loud: true, time });
        const key = want === LAA ? "L" : "H";
        const say = !mine ? (want === LAA ? "They sing LAAA" : "They hiss SHHH")
          : !mic ? `Hold ${io.touch ? `the ${WORD[want]} button` : `the ${key} key`}: ${WORD[want]}`
            : want === LAA ? "Sing a long, full LAAA" : "Hiss a loud SHHH";
        return { say, now: Boolean(mine), poses };
      },
      unmount() {
        removeEventListener("keydown", down);
        removeEventListener("keyup", up);
      },
    };
  },
};
