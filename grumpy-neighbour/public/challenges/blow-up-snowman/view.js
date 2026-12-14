// Blow-Up Snowman, browser half: the snowman swells with every pump, the lane fills while the party keeps quiet.
import { live } from "../../kit/panel.js";
import { DARK, GOLD, INK, PALETTE, SNOW } from "../../art/theme.js";
import { gauge, lamps, lane, sign, stretch } from "../../kit/widgets.js";

const ON = 128;
const POP = "#ff8a5c";
const AT = { x: 545, y: 290 };

// Three balls, a scarf and a hat; `r` is the lowest ball's radius.
function snowman(surface, layer, { r, shake, colour, scarf, glow }) {
  const x = AT.x + shake;
  const head = AT.y - r * 3.4;
  surface.ellipse(layer, { x: AT.x, y: AT.y, rx: r * 1.1, ry: 5, colour: "rgba(10, 16, 40, 0.4)" });
  surface.disc(layer, { x, y: AT.y - r, r, colour, glow });
  surface.disc(layer, { x, y: AT.y - r * 2.35, r: r * 0.74, colour });
  surface.disc(layer, { x, y: head, r: r * 0.5, colour });
  surface.box(layer, { x: x - r * 0.56, y: head + r * 0.36, w: r * 1.12, h: r * 0.28, radius: r * 0.14, colour: scarf });
  surface.box(layer, { x: x - r * 0.36, y: head - r * 0.98, w: r * 0.72, h: r * 0.6, radius: 2, colour: DARK });
  surface.box(layer, { x: x - r * 0.6, y: head - r * 0.46, w: r * 1.2, h: r * 0.14, radius: 2, colour: DARK });
  for (const side of [-1, 1]) surface.disc(layer, { x: x + side * r * 0.19, y: head - r * 0.05, r: Math.max(1.5, r * 0.07), colour: DARK });
}

// What is left of him after the bang: scraps flying apart.
function scraps(surface, layer, { r, since, scarf }) {
  for (let i = 0; i < 10; i++) {
    const angle = i * 0.63 + 0.2;
    const far = r * (0.6 + Math.min(1, since * 3) * 1.6);
    surface.disc(layer, { x: AT.x + Math.cos(angle) * far, y: AT.y - r * 1.8 + Math.sin(angle) * far, r: 3 + (i % 3) * 2, colour: i % 4 ? SNOW : scarf, alpha: Math.max(0.25, 1 - since) });
  }
}

export default {
  id: "blow-up-snowman",
  name: "Blow-Up Snowman",
  hint: () => "My blow-up snowman is flat. Pump him up. Do not pop him!",
  how: "Every HO from anyone pumps the snowman. When he creaks, hush for two seconds to tie him off.",
  button: "HO!",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    const rounds = io.spec.rounds;
    let since = 0;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        if (ready && !hold) io.signal("loud", io.sensors.read("level").level ?? 0);
        const tap = io.touch ? "tap the round button" : "tap Space";
        state.set(!performs ? ""
          : ready ? "Your microphone is on. Any noise in the room pumps him!"
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off: ${tap} once for every HO.`);

        const index = Math.min(shared.round, rounds.length - 1);
        const round = rounds[index];
        const phase = hold ? 0 : shared.phase;
        const size = hold ? 0 : shared.size;
        const creak = !hold && shared.creak === 1;
        const scarf = PALETTE[round.scarf];
        since = phase === 2 ? since + dt : 0;
        tally.set(`Snowman ${index + 1} of ${rounds.length} · ${size} ${size === 1 ? "pump" : "pumps"}`);

        lane(surface, layer, { label: "QUIET", colour: creak || phase === 1 ? GOLD : INK });
        const quiet = phase === 1 ? 1 : phase === 0 && !hold ? shared.quiet / io.spec.tie : 0;
        if (quiet > 0) stretch(surface, layer, { from: 0, to: quiet, colour: GOLD, alpha: creak || phase === 1 ? 1 : 0.6 });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.level >= ON });
        const shown = mine ?? cast[0];
        if (shown) gauge(surface, layer, { value: shown.slots.level / 255, line: ON / 255, label: mine ? "you" : "" });

        const r = Math.min(34, 15 + size * 2.4);
        if (phase === 2) scraps(surface, layer, { r, since, scarf });
        else {
          snowman(surface, layer, {
            r, scarf, shake: creak ? Math.sin(time * 45) * 2.5 : 0, colour: creak ? "#ffd9c9" : SNOW,
            glow: phase === 1 ? { colour: GOLD, blur: 18 } : undefined,
          });
          if (creak) surface.text(layer, { x: AT.x, y: AT.y + 10, value: "creak… creak…", size: 13, weight: 800, align: "center", baseline: "top", colour: POP, outline: { colour: "rgba(8, 12, 28, 0.85)", width: 4 } });
        }

        // A HO throws the arms up, as on a pump handle.
        const poses = {};
        for (const member of cast) {
          const level = member.slots.level / 255;
          poses[member.seat] = { mouth: Math.min(1, level * 1.6), armL: 0.25 + level * 2.4, armR: 0.25 + level * 2.4, bob: level > 0.5 ? 5 : 0 };
        }

        if (hold) return { say: "Say HO to pump the snowman. Hush when he creaks!", poses };
        if (phase === 2) {
          sign(surface, layer, { text: "POP!", colour: POP });
          return { say: "He burst: that was one pump too many", poses };
        }
        if (phase === 1) {
          sign(surface, layer, { text: "TIED!", colour: GOLD });
          return { say: size >= round.start ? "Tied off just in time!" : "Tied off too early: he was not full yet", poses };
        }
        if (creak) {
          sign(surface, layer, { text: "SHHH!", colour: POP, loud: true, time });
          return { say: "He creaks! Not a sound until the lane is full", poses };
        }
        sign(surface, layer, { text: "HO!", colour: GOLD, loud: Boolean(mine), time });
        if (!mine) return { say: "Every HO pumps the snowman", poses };
        if (ready) return { say: "Say HO! Every HO is one pump", now: true, poses };
        return { key: "act", say: "Tap once for every HO: each is one pump", now: true, poses };
      },
      unmount() {},
    };
  },
};
