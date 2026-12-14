// Chimney Shot, browser half: the lane is the throw, the chimney a gold stretch on it, the snowball lands as far as the shout was loud.
import { turnAt } from "./rules.js";
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";
import { LANE, cursor, gauge, lane, laneX, ring, sign, stretch } from "../../kit/widgets.js";

const SNOW = "#f4f8ff";
const MID = LANE.y + LANE.h / 2;
const FLIGHT = 0.4;

export default {
  id: "chimney-shot",
  name: "Chimney Shot",
  hint: () => "Bet you cannot get a snowball down my chimney.",
  how: "First shout as loud as you can: that is your longest throw. Then one shout throws a snowball, and louder flies farther.",
  button: "THROW",

  mount(io) {
    const device = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(device.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    let was = 0;
    let flown = 1;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const ready = status === "ready";
        if (ready && !hold) io.signal("level", io.sensors.read("level").level ?? 0);
        const hand = io.touch ? "the round button" : "Space";
        device.set(!performs ? ""
          : ready ? "Your microphone is on. Nothing leaves this device but how loud you are."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, so ${hand} stands in for it: hold it longer to throw farther.`);
        tally.set(count(cast, mine, (member) => `${member.slots.pct}%`));

        const index = hold ? 0 : turnAt(io.spec, shared.tick);
        const turn = io.spec.turns[index];
        const slots = (mine ?? cast[0])?.slots ?? { level: 0, range: 255, power: 0, land: 0, state: 0, pct: 0 };
        const loud = slots.level / 255;
        const poses = {};
        for (const member of cast) {
          const level = member.slots.level / 255;
          poses[member.seat] = { mouth: Math.min(1, level * 1.6), armR: 0.3 + level * 1.9, armL: 0.25, bob: level > 0.5 ? 4 : 0 };
        }
        const button = Boolean(mine) && !ready;
        const landed = !hold && slots.state === 3;
        if (landed && was !== 3) flown = 0;
        was = hold ? 0 : slots.state;
        flown = Math.min(1, flown + dt / FLIGHT);

        if (!turn) {
          lane(surface, layer, { label: "THROW", colour: INK });
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "Every snowball is thrown", poses };
        }
        const into = hold ? 0 : shared.tick - turn.from;
        ring(surface, layer, { x: 620, y: MID, r: 11, part: 1 - into / turn.len, colour: landed ? INK : GOLD });

        if (index === 0) {
          lane(surface, layer, { label: "LOUD", colour: landed ? GOLD : INK });
          const fill = landed ? slots.range / 255 : loud;
          if (fill > 0.02) stretch(surface, layer, { from: 0, to: fill, colour: landed ? GOLD : SNOW, alpha: 0.9 });
          gauge(surface, layer, { value: loud, line: 0.5, label: mine ? "you" : "" });
          if (hold) return { say: "First one big shout, then one shout for every snowball", poses };
          if (landed) {
            sign(surface, layer, { text: "THAT FAR!", colour: GOLD });
            return { say: "That shout is your longest throw. Now aim for the chimney", poses };
          }
          sign(surface, layer, { text: mine ? "SHOUT!" : "THEIR SHOUT", colour: GOLD, loud: Boolean(mine), time });
          if (button) return { key: "act", say: "Hold it long, then let go: this sets your longest throw", now: true, poses };
          return { say: mine ? "One big shout: this sets your longest throw" : "Their loudest shout sets their longest throw", now: Boolean(mine), poses };
        }

        const at = turn.at / 1000;
        const half = turn.half / 1000;
        lane(surface, layer, { label: "THROW", colour: GOLD });
        stretch(surface, layer, { from: at - half, to: at + half, colour: GOLD, alpha: 0.85 });
        surface.text(layer, { x: laneX(at), y: LANE.y + LANE.h + 5, value: "CHIMNEY", size: 12, weight: 800, align: "center", baseline: "top", colour: GOLD, outline: OUTLINE });
        gauge(surface, layer, { value: Math.min(1, slots.level / Math.max(1, slots.range)), line: at, label: mine ? "you" : "" });

        if (landed) {
          const land = slots.land / 200;
          const off = Math.abs(land - at) - half;
          const x = LANE.x + (laneX(land) - LANE.x) * flown;
          surface.disc(layer, { x, y: MID - Math.sin(flown * Math.PI) * 30, r: 9, colour: SNOW, glow: flown === 1 && off <= 0.003 ? { colour: GOLD, blur: 14 } : undefined });
          if (flown < 1) { sign(surface, layer, { text: "WHEEE…", colour: INK }); return { say: "The snowball flies", poses }; }
          if (off <= 0.003) { sign(surface, layer, { text: "IN!", colour: GOLD }); return { say: "Down the chimney!", poses }; }
          const short = land < at;
          sign(surface, layer, { text: short ? "TOO SHORT" : "TOO FAR", colour: INK });
          return { say: short ? "Too short: shout louder next time" : "Too far: shout softer next time", poses };
        }

        if (slots.state === 2) cursor(surface, layer, { at: slots.power / 200, colour: SNOW });
        surface.disc(layer, { x: LANE.x + 14, y: MID, r: 9, colour: SNOW, alpha: slots.state === 0 ? 0.4 : 1 });
        sign(surface, layer, { text: mine ? "THROW!" : "THEIR THROW", colour: GOLD, loud: Boolean(mine) && slots.state > 0, time });
        if (!mine) return { say: "A louder shout throws the snowball farther", poses };
        if (slots.state === 0) return { say: "Quiet first, then throw", poses };
        if (button) return { key: "act", say: "Hold, then let go: longer goes farther", now: true, poses };
        return { say: "One shout throws: louder flies farther. Hit the chimney", now: true, poses };
      },
      unmount() {},
    };
  },
};
