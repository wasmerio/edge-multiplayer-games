// Neighbour Says, browser half: the called action as the big word, the neighbour's lamp at the end of the lane.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, GRUMPY, INK, OUTLINE } from "../../art/theme.js";
import { cursor, gauge, lane, sign, stretch } from "../../kit/widgets.js";
import { ACTS, LINE, callAt } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const MISS = "#ff8a5c";
const LAMP = { x: 645, y: 105, r: 17 };
// The two actions a device measures: signal, sensor, device, stand-in key, what to do.
const SENSED = [
  { name: "shout", sensor: "level", device: "microphone", code: "KeyS", key: "S", verb: "shout", doing: "shout out loud" },
  { name: "wave", sensor: "motion", device: "camera", code: "KeyW", key: "W", verb: "wave", doing: "wave your arms" },
];

function lamp(surface, layer, lit) {
  surface.disc(layer, { ...LAMP, colour: lit ? GOLD : "rgba(8, 12, 28, 0.72)", glow: lit ? { colour: GOLD, blur: 18 } : undefined });
  surface.disc(layer, { ...LAMP, colour: lit ? GOLD : INK, stroke: 3, alpha: lit ? 1 : 0.5 });
  surface.text(layer, { x: LAMP.x, y: LAMP.y + 22, value: lit ? "LIT" : "DARK", size: 12, weight: 800, align: "center", baseline: "top", colour: lit ? GOLD : INK, outline: OUTLINE });
}

export default {
  id: "neighbour-says",
  name: "Neighbour Says",
  hint: () => "Do as I say. And only when I say it.",
  how: "Do what the sign calls: shout, wave or knock. But only while the lamp is lit: when it is dark, do nothing.",
  button: "KNOCK",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    const pads = el("div", "neighbour-says-pads");
    const performs = io.role === "cast";
    const held = {};
    const usable = {};
    const padOf = {};
    let preview = null;
    const onKey = (event) => { const hit = SENSED.find((each) => each.code === event.code); if (hit) held[hit.name] = event.type === "keydown"; };
    if (performs) {
      for (const each of SENSED) {
        io.sensors.open(each.sensor);
        const pad = el("button", "neighbour-says-pad", io.touch ? each.verb.toUpperCase() : `${each.key} = ${each.verb.toUpperCase()}`);
        pad.type = "button";
        const set = (down) => () => { held[each.name] = down; pad.dataset.held = down ? "1" : "0"; };
        pad.addEventListener("pointerdown", set(true));
        for (const type of ["pointerup", "pointercancel", "pointerleave"]) pad.addEventListener(type, set(false));
        pads.append(pad);
        padOf[each.name] = pad;
      }
      addEventListener("keydown", onKey);
      addEventListener("keyup", onKey);
    }
    io.panel.replaceChildren(state.node, pads, tally.node);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const spec = io.spec;
        if (performs) {
          for (const each of SENSED) {
            const ready = io.sensors.status(each.sensor) === "ready";
            const got = ready ? io.sensors.read(each.sensor) : {};
            usable[each.name] = ready && !["none", "dark", "gone"].includes(got.picture);
            // A device that is off is played on its key or its pad.
            if (!hold) io.signal(each.name, Math.max(usable[each.name] ? got[each.sensor] ?? 0 : 0, held[each.name] ? 255 : 0));
            if (padOf[each.name].hidden !== usable[each.name]) padOf[each.name].hidden = usable[each.name];
          }
          if (usable.wave && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
          const lacks = SENSED.filter((each) => !usable[each.name]);
          state.set(lacks.length === 0 ? "Microphone and camera are on. Only how loud you are and how much you move leave this device."
            : `No ${lacks.map((each) => each.device).join(" or ")}: ${io.touch ? "hold a pad" : `hold ${lacks.map((each) => `${each.key} to ${each.verb}`).join(", ")}`} instead.`);
        }
        tally.set(count(cast, mine, (member) => `${Math.max(0, member.slots.right - member.slots.broken)}/${spec.lit}`));

        const tick = hold ? 0 : shared.cursor;
        const at = hold ? null : callAt(spec, tick);
        const lit = Boolean(at?.call.lit);
        lane(surface, layer, { label: !at ? "WAIT" : lit ? "DO IT" : "FREEZE", colour: lit ? GOLD : INK });
        // A call shows its lamp only once it is open: nobody can read ahead.
        for (const call of spec.calls) {
          const open = !hold && call.from <= tick;
          stretch(surface, layer, { from: call.from / spec.total, to: (call.from + call.len) / spec.total, colour: open && call.lit ? GOLD : INK, alpha: !open ? 0.16 : call.lit ? 0.85 : 0.4 });
        }
        cursor(surface, layer, { at: tick / spec.total });
        lamp(surface, layer, lit);

        const shown = mine ?? cast[0];
        const poses = {};
        for (const member of cast) {
          const { shout, wave, did } = member.slots;
          const swing = wave >= LINE ? Math.sin(time * 14 + member.seat) * 0.6 : 0;
          poses[member.seat] = { mouth: Math.min(1, (shout / 255) * 1.6), bob: shout >= LINE ? Math.abs(Math.sin(time * 18)) * 5 : 0, armL: wave >= LINE ? 2.2 + swing : 0.25, armR: did & 8 ? 1.6 : wave >= LINE ? 2.2 - swing : 0.25 };
        }
        if (hold) return { say: "Do what the sign says, but only while the lamp is lit", poses };
        if (!at) {
          const last = tick > spec.calls[0].from ? shown?.slots.last : 0;
          sign(surface, layer, { text: last === 1 ? "GOOD!" : last === 2 ? "OOPS!" : "READY…", colour: last === 2 ? MISS : INK });
          return { say: "Watch the lamp: act only when it is lit", poses };
        }

        const { acts } = at.call;
        const sensed = SENSED[acts.find((k) => k < 2)];
        if (sensed && shown) gauge(surface, layer, { value: shown.slots[sensed.name] / 255, line: LINE / 255, label: sensed.verb });
        const done = (shown?.slots.did ?? 0) & 7;
        const called = acts.map((k) => ACTS[k]).join(" + ");
        if (!lit) {
          sign(surface, layer, { text: done ? "IT WAS DARK!" : `${called}!`, colour: done ? MISS : GRUMPY });
          return { say: mine ? "The lamp is dark: do nothing" : "The lamp is dark: they must do nothing", poses };
        }
        const got = done === acts.reduce((bits, k) => bits | (1 << k), 0);
        sign(surface, layer, { text: got ? "GOT IT!" : `${called}!`, colour: GOLD, loud: !got && acts.length === 1 && Boolean(mine), time });
        if (!mine) return { say: `The lamp is lit: they ${acts.map((k) => ACTS[k].toLowerCase()).join(" and ")}`, poses };
        if (got) return { say: "Got it: now nothing else", poses };
        const how = acts.map((k) => (k === 2 ? "knock" : usable[SENSED[k].name] ? SENSED[k].doing : `${io.touch ? "hold the pad" : `hold ${SENSED[k].key}`} to ${SENSED[k].verb}`));
        const say = `${how.join(" and ")}!`;
        return { key: acts.includes(2) ? "act" : undefined, say: say[0].toUpperCase() + say.slice(1), now: true, poses };
      },
      unmount() {
        removeEventListener("keydown", onKey);
        removeEventListener("keyup", onKey);
        preview?.remove();
      },
    };
  },
};
