// Sleeping Dog, browser half: the lane is the path, each performer a dot on it, the gauge is movement against the line.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, OUTLINE } from "../../art/theme.js";
import { gauge, lane, laneX, LANE, sign, stretch } from "../../kit/widgets.js";

const ALARM = "#ff8a5c";
const FUR = "#c99363";
const EAR = "#8a5a3a";
const MID = LANE.y + LANE.h / 2;

// Rex, left of the big word: asleep (0), ear up (1) or awake (2).
function dog(surface, layer, mood, time) {
  const x = 540;
  const y = 232;
  surface.box(layer, { x: x - 26, y: y - 8, w: 46, h: 20, radius: 10, colour: FUR });
  surface.disc(layer, { x: x + 24, y: y - (mood === 2 ? 12 : 3), r: 12, colour: FUR });
  surface.box(layer, { x: x + 15, y: y - (mood === 2 ? 34 : mood === 1 ? 25 : 8), w: 7, h: 15, radius: 3, colour: EAR });
  const word = mood === 2 ? "!!" : mood === 1 ? "?" : "z".repeat(1 + (Math.floor(time * 2) % 3));
  surface.text(layer, { x: x + 40, y: y - 24, value: word, size: 16, weight: 800, align: "left", baseline: "middle", colour: mood ? ALARM : INK, outline: OUTLINE });
}

const pose = (phase, member, time) => {
  const level = member.slots.level / 255;
  if (phase < 2) return level < 0.2 ? { armL: 0.25, armR: 0.25, bob: 0 } : { armL: 2.0 + Math.sin(time * 11) * 0.9 * level, armR: 2.0 + Math.cos(time * 9) * 0.9 * level, bob: 0, mouth: 0.5 };
  if (member.slots.mood === 2) return { armL: 2.6, armR: 2.6, bob: 0, mouth: 1 };
  return { armL: 0.4, armR: 0.4, bob: Math.abs(Math.sin(time * 6 + member.seat)) * 20 * level, walk: level > 0.04 };
};

export default {
  id: "sleeping-dog",
  name: "Sleeping Dog",
  hint: () => "Ssh. Rex is asleep on the path. Wake him and you answer for it.",
  how: "Wave big to say hello: that sets your line. Then sneak: small moves carry you along the path, big ones wake Rex.",
  button: "CREEP",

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
        const ready = status === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        if (ready) {
          if (!hold) io.signal("motion", got.motion ?? 0);
          if (!preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        }
        const blind = got.picture === "none" || got.picture === "dark" || got.picture === "gone";
        const button = performs && (!ready || blind);
        const stand = `so ${io.touch ? "the round button" : "Space"} stands in: hold it to wave, then hold and let go to creep.`;
        state.set(!performs ? ""
          : blind ? `Your camera shows no picture, ${stand}`
          : ready ? "Your camera is on. Nothing leaves this device but how much you move."
            : status === "opening" ? "Allow the camera when the browser asks…"
              : `Your camera is off, ${stand}`);
        tally.set(count(cast, mine, (member) => `${Math.round(member.slots.pos / 2.55)}%`));

        const phase = hold ? 0 : shared.phase;
        const shown = mine ?? cast[0];
        const mood = phase >= 2 ? shown?.slots.mood ?? 0 : 0;
        const at = (shown?.slots.pos ?? 0) / 255;
        const stirs = io.spec.zones.some((zone) => at > zone.from && at < zone.to);

        lane(surface, layer, { label: "PATH", colour: mood === 1 || mood === 2 ? ALARM : INK });
        for (const zone of io.spec.zones) stretch(surface, layer, { from: zone.from, to: zone.to, colour: ALARM, alpha: 0.5 });
        for (const member of cast) {
          const x = laneX(member.slots.pos / 255);
          if (member === mine) surface.disc(layer, { x, y: MID, r: 16, colour: INK });
          surface.disc(layer, { x, y: MID, r: member === mine ? 12 : 10, colour: member.colour, glow: member.slots.mood === 3 ? { colour: GOLD, blur: 14 } : undefined });
        }
        dog(surface, layer, mood === 3 ? 0 : mood, time);
        if (shown) {
          const level = shown.slots.level / 255;
          if (phase < 2) gauge(surface, layer, { value: level, line: 0.6, colour: GOLD, label: "wave" });
          else gauge(surface, layer, { value: level, line: shown.slots.line / 255, colour: ALARM, label: mine ? "you" : "" });
        }
        const poses = {};
        for (const member of cast) poses[member.seat] = pose(phase, member, time + member.seat);
        const key = button ? "act" : undefined;

        if (hold) return { say: "First a big wave, then sneak past Rex", poses };
        if (phase === 0) {
          sign(surface, layer, { text: "WAVE!", colour: GOLD, loud: true, time });
          return { say: !mine ? "They wave hello" : button ? "Hold to wave hello" : "Wave big to say hello", key, now: Boolean(mine), poses };
        }
        if (phase === 1) {
          sign(surface, layer, { text: "SSH…", colour: INK });
          return { say: button ? "Let go: Rex is asleep" : "Go still: Rex is asleep", poses };
        }
        if (mood === 3 || phase === 3) {
          sign(surface, layer, { text: mood === 3 ? "PAST!" : "TIME!", colour: mood === 3 ? GOLD : INK });
          return { say: mood === 3 ? "Past Rex, and he never knew" : "Rex sleeps on", poses };
        }
        if (mood === 2) {
          sign(surface, layer, { text: "WOOF!", colour: ALARM, loud: true, time });
          return { say: "Rex woke up and you slipped back: keep still", poses };
        }
        if (mood === 1) {
          sign(surface, layer, { text: "CAREFUL!", colour: ALARM });
          return { say: button ? "Let go: his ear twitches" : "Too big: his ear twitches, move less", poses };
        }
        sign(surface, layer, { text: "SNEAK", colour: INK });
        if (!mine) return { say: "They sneak past Rex", poses };
        if (!stirs && io.spec.zones.some((zone) => at > zone.from - 0.06 && at <= zone.from)) return { say: button ? "Rex is about to stir: shorter holds" : "Rex is about to stir: ease off", key, poses };
        if (stirs) return { say: button ? "Rex stirs here: shorter holds" : "Rex stirs here: move even less", key, poses };
        return { say: button ? "Hold to creep, let go before the bar reaches the line" : "Move a little: keep the bar under the line", key, poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
