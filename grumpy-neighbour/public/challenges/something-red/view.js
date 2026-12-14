// Something Red, browser half: the asked colour as the big word, a dot that grows as the camera sees it, a ring that fills while it is held.
import { NAMES } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { cursor, lamps, lane, ring, sign, stretch } from "../../kit/widgets.js";

const HUE = ["#ff5a5a", "#52d273", "#5aa2ff"];
const SPOT = { x: 632, y: 196, r: 24 };
const bit = (mask, i) => ((mask >> i) & 1) === 1;
const got = (mask) => [0, 1, 2, 3].filter((i) => bit(mask, i)).length;

export default {
  id: "something-red",
  name: "Something Red",
  hint: () => "Everything out here is white. Bring me a bit of colour!",
  how: "Find something of the colour the neighbour asks for. Hold it close to your camera until the ring fills.",
  button: "SHOW",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    const { asks, total } = io.spec;
    let preview = null;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const ready = status === "ready";
        const seen = ready ? io.sensors.read("motion") : {};
        if (ready && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        if (ready && !hold) for (const name of NAMES) io.signal(name, seen[name] ?? 0);
        const starting = status === "opening" || seen.picture === "wait";
        const sees = ready && seen.picture === "ok" && seen.red !== undefined;
        const press = io.touch ? "the round button" : "Space";
        state.set(!performs ? ""
          : sees ? "Your camera is on. Nothing leaves this device but how much red, green and blue it sees."
            : starting ? "Allow the camera when the browser asks…"
              : `Your camera ${ready ? "sees no colours" : "is off"}, so ${press} stands in for it: hold it when a colour is asked.`);
        tally.set(count(cast, mine, (member) => `${got(member.slots.mask)}/${asks.length}`));

        const index = Math.min(shared.ask, asks.length - 1);
        const ask = asks[index];
        const asking = !hold && shared.phase === 1;
        const slots = (mine ?? cast[0])?.slots ?? { fill: 0, mask: 0, lit: 0, near: 0 };
        const has = asking && bit(slots.mask, index);
        const tint = ask.any ? GOLD : HUE[ask.need[0]];

        lane(surface, layer, { label: "SHOW", colour: asking ? tint : INK });
        asks.forEach((each, i) => {
          const hues = each.any ? HUE : each.need.map((c) => HUE[c]);
          hues.forEach((colour, k) => stretch(surface, layer, {
            from: (each.from + (each.len * k) / hues.length) / total, to: (each.from + (each.len * (k + 1)) / hues.length) / total,
            colour, alpha: bit(slots.mask, i) ? 1 : 0.5,
          }));
        });
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / total });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => asking && bit(member.slots.mask, index) });

        // One dot per asked colour: it grows to its circle as the camera sees more of it, then the ring fills.
        const lit = [0, 1, 2].find((c) => bit(slots.lit, c));
        const dots = ask.any ? [asking && lit !== undefined ? lit : Math.floor(time * 2) % 3] : ask.need;
        dots.forEach((c, k) => {
          const y = SPOT.y + (k - (dots.length - 1) / 2) * 68;
          const full = has || (asking && bit(slots.lit, c));
          surface.disc(layer, { x: SPOT.x, y, r: SPOT.r, colour: "rgba(8, 12, 28, 0.72)" });
          surface.disc(layer, { x: SPOT.x, y, r: full ? SPOT.r : 5 + (SPOT.r - 9) * (asking ? slots.near / 255 : 0), colour: HUE[c], glow: full ? { colour: HUE[c], blur: 14 } : undefined });
          surface.disc(layer, { x: SPOT.x, y, r: SPOT.r, colour: INK, stroke: 2, alpha: 0.7 });
          if (asking) ring(surface, layer, { x: SPOT.x, y, r: SPOT.r + 6, part: has ? 1 : slots.fill / 255 });
        });

        const poses = {};
        for (const member of cast) {
          const done = asking && bit(member.slots.mask, index);
          poses[member.seat] = done ? { armL: 2.4, armR: 2.4, bob: Math.abs(Math.sin(time * 8 + member.seat)) * 6, mouth: 0.6 }
            : { armL: 0.25, armR: asking ? 0.25 + (member.slots.near / 255) * 2 : 0.25, bob: 0 };
        }

        if (hold || shared.phase === 0) {
          if (!hold) sign(surface, layer, { text: "READY…", colour: INK });
          return { say: mine ? "Start with nothing held up to your camera" : "A colour is coming", poses };
        }
        if (shared.phase === 2) {
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "That was the last colour", poses };
        }
        if (has) {
          sign(surface, layer, { text: "GOT IT!", colour: GOLD });
          return { say: index < asks.length - 1 ? "Got it! The next colour is coming" : "Got it!", poses };
        }
        const words = ask.any ? "red, green or blue" : ask.need.map((c) => NAMES[c]).join(" and ");
        const text = ask.any ? "ANY COLOUR" : ask.need.map((c) => NAMES[c].toUpperCase()).join(" + ");
        sign(surface, layer, { text: dots.length > 1 || ask.any ? text : `${text}!`, colour: tint, loud: Boolean(mine) && text.length < 7, time });
        if (!mine) return { say: `They look for something ${words}`, poses };
        if (sees) return { say: slots.near >= 255 ? "Keep it there until the ring fills" : `Hold something ${words} close to your camera`, now: true, poses };
        return { key: "act", say: `No camera: hold ${io.touch ? "the button" : "Space"} to show ${words}`, now: true, poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
