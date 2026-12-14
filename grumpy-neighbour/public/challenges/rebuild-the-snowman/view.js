// Rebuild the Snowman, browser half: three spots with snowballs, the goal marked, a button under each spot.
import { el, live, sheet } from "../../kit/panel.js";
import { DARK, GOLD, INK, OUTLINE, SNOW_DEEP, WARM } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";
import { decode, top } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const X = [270, 426, 582];
const BASE = 372;
const RADIUS = [34, 25, 17];
const KEYS = ["1", "2", "3"];
const RIM = "#4a5d8f";
const HATS = ["#e84a5f", "#4d8dff", "#2a9d8f", "#c77dff", "#f4a261", "#52b788", "#ff8fab", "#ffd166"];

export default {
  id: "rebuild-the-snowman",
  name: "Rebuild the Snowman",
  hint: () => "My snowman stands in the wrong place. Move him. Carefully.",
  how: "Tap a pile to lift its top ball, tap another to drop it on. Never a big ball on a small one. Rebuild the snowman on the gold spot.",
  button: "TAP",

  mount(io) {
    const performs = io.role === "cast";
    const tally = live("line tally");
    const buttons = KEYS.map((key, spot) => {
      const button = el("button", "rebuild-pile", `${io.touch ? "" : `${key} · `}Pile ${spot + 1}`);
      button.type = "button";
      button.dataset.goal = spot === io.spec.target ? "1" : "0";
      button.addEventListener("click", () => tap(spot));
      return button;
    });
    io.panel.replaceChildren(tally.node, ...(performs ? [el("div", "rebuild-piles", "")] : []));
    if (performs) io.panel.lastChild.append(...buttons);
    let count = 0;
    let pile = 0;
    let held = false;
    const press = (event) => { const spot = KEYS.indexOf(event.key); if (spot >= 0 && performs && !held) tap(spot); };
    function tap(spot) {
      if (held) return;
      pile = spot + 1;
      count = (count % 255) + 1;
    }
    document.addEventListener("keydown", press);

    return {
      frame({ cast, mine, surface, layer, time, hold }) {
        held = hold;
        const shown = mine ?? cast[0];
        const slots = shown?.slots;
        const pos = slots?.where ? decode(slots.where - 1, io.spec.balls) : decode(io.spec.start, io.spec.balls);
        const lifted = slots ? slots.lift - 1 : -1;
        const built = slots?.built === 1;
        const moves = slots?.moves ?? 0;
        if (performs && !hold) { io.signal("pile", pile); io.signal("count", count); }
        tally.set(`Moves ${moves} · best ${io.spec.par}`);

        lane(surface, layer, { label: "MOVES", colour: GOLD });
        stretch(surface, layer, { from: 0, to: Math.min(1, moves / (io.spec.par * 2)), colour: moves <= io.spec.par + io.spec.spare ? GOLD : INK, alpha: 0.85 });

        let hover = null;
        for (let spot = 0; spot < 3; spot++) {
          const goal = spot === io.spec.target;
          surface.disc(layer, { x: X[spot], y: BASE + 6, r: 52, colour: goal ? GOLD : SNOW_DEEP, alpha: goal ? 0.4 : 0.22, stroke: goal ? 4 : 0 });
          let rise = BASE;
          let topAt = null;
          for (let ball = 0; ball < io.spec.balls; ball++) {
            if (pos[ball] !== spot || ball === lifted) continue;
            const r = RADIUS[ball];
            topAt = { x: X[spot], y: rise - r, r, ball };
            surface.disc(layer, { x: topAt.x, y: topAt.y, r, colour: "#fdfdff" });
            surface.disc(layer, { x: topAt.x, y: topAt.y, r, colour: RIM, stroke: 4 });
            rise -= r * 1.8;
          }
          if (topAt && built && goal) face(surface, layer, topAt, HATS[io.spec.hat]);
          if (goal) surface.text(layer, { x: X[spot], y: BASE + 40, value: "SNOWMAN HERE", size: 14, weight: 800, align: "center", baseline: "middle", colour: GOLD, outline: OUTLINE });
          if (lifted >= 0 && pos[lifted] === spot) hover = { x: X[spot], y: Math.min(BASE - RADIUS[lifted] - 26, rise - RADIUS[lifted] - 14), r: RADIUS[lifted] };
        }
        if (hover) surface.disc(layer, { x: hover.x, y: hover.y + Math.sin(time * 6) * 2, r: hover.r, colour: WARM, glow: { colour: GOLD, blur: 14 } });

        const poses = {};
        for (const member of cast) poses[member.seat] = member.slots.lift > 0 ? { armL: -2.4, armR: -2.4, bob: Math.sin(time * 6) * 0.1 } : { armL: 0.3, armR: 0.3 };
        const lifting = lifted >= 0;
        if (hold) return { say: "Move the whole snowman to the gold spot", poses };
        if (built) {
          sign(surface, layer, { text: "BUILT!", colour: GOLD });
          return { say: "The snowman stands in the right place", poses };
        }
        sign(surface, layer, { text: lifting ? "DROP" : "LIFT", colour: GOLD, loud: Boolean(mine), time });
        const say = lifting ? "Tap a pile to drop the ball on it" : "Tap a pile to lift its top ball";
        return { say: mine ? say : "They move the snowman", now: Boolean(mine), poses };
      },
      unmount() { document.removeEventListener("keydown", press); },
    };
  },
};

function face(surface, layer, ball, colour) {
  surface.disc(layer, { x: ball.x - ball.r * 0.35, y: ball.y - ball.r * 0.2, r: 3, colour: DARK });
  surface.disc(layer, { x: ball.x + ball.r * 0.35, y: ball.y - ball.r * 0.2, r: 3, colour: DARK });
  surface.disc(layer, { x: ball.x, y: ball.y + 3, r: 4, colour: "#ff8a3c" });
  surface.box(layer, { x: ball.x - ball.r * 0.8, y: ball.y - ball.r - 4, w: ball.r * 1.6, h: 6, radius: 3, colour: DARK });
  surface.box(layer, { x: ball.x - ball.r * 0.5, y: ball.y - ball.r - 24, w: ball.r, h: 22, radius: 4, colour });
}
