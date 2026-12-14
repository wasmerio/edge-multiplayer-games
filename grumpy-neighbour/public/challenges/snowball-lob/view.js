// Snowball Lob, browser half: a can slides along the fence on the lane; tap the strip where it will be a second on.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK, WARM, PINE } from "../../art/theme.js";
import { lane, laneX, LANE, mark, sign } from "../../kit/widgets.js";
import { canAt, canIndex } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));
const FLIGHT = 30;

export default {
  id: "snowball-lob",
  name: "Snowball Lob",
  hint: () => "His tin cans rattle along the fence all night long.",
  how: "A tin can slides along the fence. Your snowball takes a second to fly: tap the strip where the can will be.",
  button: "LOB",

  mount(io) {
    const performs = io.role === "cast";
    const fence = el("div", "snowlob-fence");
    const can = el("div", "snowlob-can");
    const aimLine = el("div", "snowlob-aim");
    fence.append(can, aimLine);
    fence.dataset.live = performs ? "1" : "0";
    const tally = live("line tally");
    io.panel.replaceChildren(fence, tally.node);
    const start = io.spec.end - io.spec.cans.length * io.spec.span;
    let aim = 128;
    let counter = 0;
    let thrownAt = -1;
    let holding = true;
    let index = -1;

    const place = (event) => {
      const box = fence.getBoundingClientRect();
      aim = Math.round(255 * Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)));
      aimLine.style.left = `${(aim / 255) * 100}%`;
    };
    const lob = () => {
      if (!performs || holding || index < 0 || thrownAt === index) return;
      thrownAt = index;
      counter = (counter % 255) + 1;
    };
    const onDown = (event) => { place(event); lob(); };
    const onKey = (event) => { if (event.code === "Space") lob(); };
    const onButton = (event) => { if (event.target.closest?.('[data-engine-touch="act=1"]')) lob(); };
    if (performs) {
      fence.addEventListener("pointermove", place);
      fence.addEventListener("pointerdown", onDown);
      document.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onButton, true);
    }
    aimLine.style.left = "50%";

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        holding = hold;
        const now = hold ? 0 : shared.now;
        index = canIndex(io.spec, now);
        const at = Math.max(0, index);
        const shown = io.spec.cans[at];
        const s = now - start - at * io.spec.span;
        const here = canAt(shown, Math.max(0, s));
        if (performs && !hold) { io.signal("aim", aim); io.signal("throw", counter); }
        can.style.left = `${here * 100}%`;
        can.style.width = `${io.spec.half * 200}%`;
        can.style.opacity = index < 0 ? "0.3" : "0.85";
        tally.set(count(cast, mine, (member) => `${member.slots.shots}/${io.spec.cans.length}`));

        lane(surface, layer, { label: "FENCE", colour: GOLD });
        const width = io.spec.half * 2 * LANE.w;
        surface.box(layer, { x: laneX(here) - width / 2, y: LANE.y + 6, w: width, h: LANE.h - 12, radius: 8, colour: WARM, alpha: index < 0 ? 0.35 : 1 });
        if (io.spec.guide && index >= 0) mark(surface, layer, { at: canAt(shown, s + FLIGHT), state: "todo", colour: PINE, time });

        const performer = mine ?? cast[0];
        for (const member of cast) {
          const age = member.slots.age;
          if (member.slots.shots === 0 || age > 60 || (member !== performer && cast.length > 1 && member.slots.age > 30)) continue;
          const x = laneX(member.slots.aim / 255);
          const y = 240 - Math.min(1, age / FLIGHT) * (240 - (LANE.y + LANE.h / 2));
          if (age < FLIGHT) surface.disc(layer, { x, y, r: 9, colour: INK, glow: { colour: INK, blur: 8 } });
          else surface.disc(layer, { x, y, r: 10 + (age - FLIGHT) / 3, colour: member.slots.last > 127 ? GOLD : INK, alpha: 1 - (age - FLIGHT) / 40 });
        }

        if (hold) return { say: "Tap the fence where the can will be in a second", poses: {} };
        const mineDone = mine && mine.slots.shots > at;
        sign(surface, layer, {
          text: index < 0 ? "READY…" : !mine ? "THEIR THROW" : mineDone ? (mine.slots.last > 127 ? "NICE!" : "MISSED") : "LOB!",
          colour: mineDone && mine.slots.last > 127 ? GOLD : INK, loud: Boolean(mine) && !mineDone && index >= 0, time,
        });
        const poses = {};
        for (const member of cast) poses[member.seat] = { armR: member.slots.age < 12 ? -2.6 : 0.3, armL: 0.3 };
        return { key: "act", say: "Tap the fence where the can will be in a second", now: Boolean(mine) && !mineDone && index >= 0, poses };
      },
      unmount() {
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onButton, true);
        fence.remove();
      },
    };
  },
};
