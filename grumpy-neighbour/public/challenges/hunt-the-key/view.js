// Hunt the Key, browser half: the lantern on the snowy lane, the warmth gauge for those who may see it, a slider in the panel.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { LANE, gauge, lane, laneX, mark, sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));
const MISS = "#ff8a5c";
const RATE = 110;

export default {
  id: "hunt-the-key",
  name: "Hunt the Key",
  hint: () => "I dropped my key in the snow. Warmer... colder...",
  how: "Slide the lantern and dig for the key where the gauge says HOT. With a guide, only the guide sees the gauge: call out warmer or colder.",
  button: "DIG",

  mount(io) {
    const spec = io.spec;
    const seeker = io.role === "cast" && io.place === 0;
    const tally = live("line tally");
    const slider = el("input", "hunt-the-key-slider");
    Object.assign(slider, { type: "range", min: "1", max: "255", value: String(spec.start) });
    slider.setAttribute("aria-label", "Lantern");
    io.panel.replaceChildren(...(seeker ? [slider] : []), tally.node);
    const held = { ArrowLeft: false, ArrowRight: false };
    let target = spec.start;
    let touched = false;
    const onKey = (event) => { if (event.key in held) held[event.key] = event.type === "keydown"; };
    const onSlide = () => { target = Number(slider.value); touched = true; };
    if (seeker) {
      window.addEventListener("keydown", onKey);
      window.addEventListener("keyup", onKey);
      slider.addEventListener("input", onSlide);
    }
    let drawn = -1;

    return {
      frame({ shared, cast, surface, layer, dt, time, hold }) {
        const lantern = hold ? spec.start : shared.lantern;
        if (seeker && !hold) {
          const push = (held.ArrowRight ? 1 : 0) - (held.ArrowLeft ? 1 : 0);
          if (push) { target = Math.max(1, Math.min(255, target + push * RATE * dt)); touched = true; }
          if (touched) io.signal("pos", Math.max(1, Math.round(target)));
        }
        const shownAt = Math.round(touched ? target : lantern);
        if (seeker && shownAt !== drawn) { drawn = shownAt; slider.value = String(shownAt); }

        const total = spec.keys.length;
        const mask = hold ? 0 : shared.found;
        const found = spec.keys.filter((_, i) => mask & (1 << i)).length;
        const spare = hold ? total * 2 : shared.spare;
        tally.set(`Keys ${found}/${total} · ${spare} wrong ${spare === 1 ? "dig" : "digs"} left`);
        // The seeker reads the gauge only in the practice, or when there is no guide.
        const sees = !seeker || spec.level === 0 || cast.length === 1;
        const lit = sees && !hold && shared.lit === 1;
        const frozen = !hold && shared.frozen > 0;
        const hot = lit && shared.warm >= spec.line;

        lane(surface, layer, { label: "SNOW", colour: INK });
        spec.keys.forEach((key, i) => { if (mask & (1 << i)) mark(surface, layer, { at: key / 255, state: "done", colour: GOLD }); });
        const x = laneX(lantern / 255);
        const y = LANE.y + LANE.h / 2;
        surface.trail(layer, { x, y: LANE.y - 10 }, { x, y }, { colour: INK, width: 3 });
        surface.disc(layer, { x, y, r: 11, colour: frozen ? MISS : WARM, glow: { colour: frozen ? MISS : WARM, blur: 18 } });
        gauge(surface, layer, { value: lit ? shared.warm / 255 : 0, line: spec.line / 255, colour: GOLD, label: sees ? "WARM" : "HIDDEN" });

        const poses = cast[0] ? { [cast[0].seat]: { armR: 0.5 + (lantern / 255) * 2, bob: frozen ? -3 : 0 } } : {};
        const slide = io.touch ? "Drag the slider" : "Slide with the arrow keys";
        if (hold) return { say: seeker ? `${slide}, then dig for the key` : "Watch the gauge: call out warmer or colder", poses };
        if (found === total) {
          sign(surface, layer, { text: "FOUND!", colour: GOLD });
          return { say: "Every key is found", poses };
        }
        const word = frozen ? "NO KEY HERE" : !sees ? "WARMER?" : !lit ? "…" : hot ? "HOT!" : shared.warm >= 150 ? "WARM" : shared.warm >= 60 ? "COOL" : "COLD";
        sign(surface, layer, { text: word, colour: frozen ? MISS : hot ? GOLD : INK, loud: hot && !frozen, time });
        if (seeker) {
          if (frozen) return { key: "act", say: "No key there: wait a moment", poses };
          if (!sees) return { key: "act", say: `${slide}, ask your guide, then dig`, poses };
          return { key: "act", say: hot ? "Hot! Dig here" : `${slide}: dig where it is hot`, now: hot, poses };
        }
        if (io.role === "cast") return { say: hot ? "Shout: dig here!" : "Tell the seeker: warmer or colder", now: hot, poses };
        return { say: "They hunt for the key in the snow", poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("keyup", onKey);
        slider.removeEventListener("input", onSlide);
      },
    };
  },
};
