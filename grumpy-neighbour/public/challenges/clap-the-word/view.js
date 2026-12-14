// Clap the Word, browser half: the word on the board, a dot for every clap heard, a ring that closes.
import { live, tally as count } from "../../kit/panel.js";
import { DISPLAY, GOLD, INK, OUTLINE } from "../../art/theme.js";
import { lane, laneX, LANE, ring } from "../../kit/widgets.js";

const MISS = "#ff8a5c";

export default {
  id: "clap-the-word",
  name: "Clap the Word",
  hint: () => "I am hard of hearing. Clap it out for me, bit by bit.",
  how: "A word shows on the sign. Clap once for each syllable before the ring closes.",
  button: "CLAP",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("level");
    const seen = new Map();

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("level") : "closed";
        const got = status === "ready" ? io.sensors.read("level") : {};
        if (performs && !hold) io.signal("claps", got.claps ?? 0);
        const key = io.touch ? "the round button" : "Space";
        state.set(!performs ? ""
          : status === "ready" ? "Your microphone listens for claps. Nothing leaves this device but the count."
            : status === "opening" ? "Allow the microphone when the browser asks…"
              : `Your microphone is off, so ${key} stands in: press it once per clap.`);
        tally.set(count(cast, mine, (member) => `${Math.round((member.slots.points / 255) * io.spec.words.length * 10) / 10}/${io.spec.words.length}`));

        const word = io.spec.words[Math.min(shared.word, io.spec.words.length - 1)];
        const shown = mine ?? cast[0];
        const listening = hold || shared.mode === 0;
        const open = !hold && shared.mode === 1;
        const heard = shown?.slots.count ?? 0;
        const last = shown?.slots.last ?? 0;

        lane(surface, layer, { label: open ? "CLAP" : "WORD", colour: open ? GOLD : INK });
        const slots = Math.max(io.spec.hyphens ? word.syl : 0, heard, 1);
        for (let i = 0; i < slots; i++) {
          const x = laneX(0.5 + (i - (slots - 1) / 2) * 0.12);
          const lit = i < heard;
          surface.disc(layer, { x, y: LANE.y + LANE.h / 2, r: 13, colour: lit ? GOLD : INK, stroke: lit ? 0 : 3, alpha: lit ? 1 : 0.6, glow: lit ? { colour: GOLD, blur: 14 } : undefined });
        }

        const text = io.spec.hyphens ? word.text.toUpperCase() : word.text.replace(/-/g, "").toUpperCase();
        const result = shared.mode === 2 && !hold ? last : 0;
        surface.text(layer, {
          x: 400, y: 182, value: text, size: Math.min(48, 470 / (text.length * 0.66)), weight: 900, family: DISPLAY, align: "center", baseline: "middle",
          colour: result === 3 ? GOLD : result > 0 ? MISS : open ? GOLD : INK, outline: { colour: "rgba(8, 12, 28, 0.9)", width: 8 },
        });
        const part = open ? 1 - shared.at / io.spec.span : 1;
        ring(surface, layer, { x: 400, y: 244, r: 22, part, colour: open ? GOLD : INK });
        if (result > 0) surface.text(layer, { x: 400, y: 244, value: result === 3 ? "✓" : result === 2 ? "close" : "✗", size: 20, weight: 800, align: "center", baseline: "middle", colour: result === 3 ? GOLD : MISS, outline: OUTLINE });

        const poses = {};
        for (const member of cast) {
          const before = seen.get(member.seat) ?? { count: 0, at: -9 };
          if (member.slots.count > before.count) before.at = time;
          before.count = member.slots.count;
          seen.set(member.seat, before);
          const clap = time - before.at < 0.2;
          poses[member.seat] = { armL: clap ? 1.3 : 0.3, armR: clap ? -1.3 : -0.3, bob: clap ? 3 : 0, mouth: 0 };
        }

        if (hold) return { say: "Clap once for each syllable of the word", poses };
        if (listening) return { say: `Get ready to clap: ${text}`, poses };
        if (!mine) return { say: "They clap out the word", poses };
        if (!open) return { say: "Next word coming", poses };
        const button = status === "ready" ? {} : { key: "act" };
        return { say: "Clap once for each syllable", now: true, ...button, poses };
      },
      unmount() {},
    };
  },
};
