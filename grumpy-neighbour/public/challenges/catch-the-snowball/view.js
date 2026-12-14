// Catch the Snowball, browser half: a ring of carollers and snowmen, a ball that flies, a button to catch it.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const START = 24;
const AIM = 16;
const CX = 410;
const CY = 262;
const SNOW = "#eaf4ff";
const nameOf = (cast, i) => cast[i]?.name ?? `Snowman ${i - cast.length + 1}`;
const seatAt =(spec, i) => ({ x: CX + Math.sin((i / spec.ring) * Math.PI * 2) * 190, y: CY - Math.cos((i / spec.ring) * Math.PI * 2) * 52 });

export default {
  id: "catch-the-snowball",
  name: "Catch the Snowball",
  hint: () => "Snowball fight! No. Snowball catch. Do not drop it.",
  how: "Tap the caroller who gets the ball next, to throw it. When a ball flies at you, press the button as it lands.",
  button: "CATCH",

  mount(io) {
    const spec = io.spec;
    const performs = io.role === "cast";
    const tally = live("line tally");
    const row = el("div", "snowball-row");
    const buttons = [];
    io.panel.replaceChildren(tally.node, row);
    let aimUntil = 0;
    let aimSeat = 0;
    let clock = 0;
    let lit = -2;
    const build = (cast) => {
      row.replaceChildren();
      buttons.length = 0;
      for (let i = 0; i < spec.ring; i++) {
        const button = el("button", "snowball-seat", nameOf(cast, i));
        button.type = "button";
        button.disabled = !performs;
        button.addEventListener("click", () => { aimSeat = i + 1; aimUntil = clock + 0.5; });
        buttons.push(button);
        row.append(button);
      }
    };

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        clock += dt;
        if (buttons.length !== spec.ring) build(cast);
        const me = mine ? cast.indexOf(mine) : -1;
        const tick = hold ? 0 : shared.tick;
        const slots = spec.holders.length - 1;
        const throwAt = (k) => START + k * spec.slot;
        const landAt = (k) => throwAt(k) + spec.flight;
        let cur = 0;
        while (cur < slots && tick >= throwAt(cur)) cur++;
        const last = cur - 1;
        const flying = !hold && last >= 0 && (shared.thrown >> last) & 1 && tick < landAt(last);
        const finished = !hold && cur >= slots && tick >= landAt(slots - 1);
        const holder = cur >= slots ? spec.holders[slots] : spec.holders[cur];
        const target = cur < slots ? spec.holders[cur + 1] : -1;
        tally.set(count(cast, mine, (member) => `${member.slots.hits}`));

        const wanted = performs && !hold && !finished && !flying && holder === me ? target : -1;
        if (wanted !== lit) { lit = wanted; buttons.forEach((button, i) => button.classList.toggle("snowball-target", i === wanted)); }
        if (performs && !hold && clock < aimUntil) io.signal("aim", aimSeat);

        Array.from({ length: spec.ring }, (_, i) => i).forEach((i) => {
          const at = seatAt(spec, i);
          const human = i < cast.length;
          const colour = human ? cast[i].colour : SNOW;
          const aimed = !flying && !finished && i === target && holder === me;
          surface.ellipse(layer, { x: at.x, y: at.y + 18, rx: 24, ry: 7, colour: "rgba(8, 12, 28, 0.45)" });
          surface.disc(layer, { x: at.x, y: at.y, r: 17, colour, glow: i === holder && !flying ? { colour: GOLD, blur: 16 } : undefined });
          if (i === me) surface.disc(layer, { x: at.x, y: at.y, r: 21, colour: GOLD, stroke: 3 });
          if (aimed) surface.disc(layer, { x: at.x, y: at.y, r: 25 + Math.sin(time * 10) * 2, colour: INK, stroke: 3 });
          surface.text(layer, { x: at.x, y: at.y + 32, value: nameOf(cast, i), size: 11, weight: 700, align: "center", baseline: "top", colour: INK });
        });

        let ball = seatAt(spec, spec.holders[0]);
        let lift = 0;
        if (flying) {
          const part = (tick - throwAt(last)) / spec.flight;
          const from = seatAt(spec, spec.holders[last]);
          const to = seatAt(spec, spec.holders[last + 1]);
          ball = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
          lift = Math.sin(part * Math.PI) * 60;
        } else if (!hold) {
          ball = seatAt(spec, finished ? spec.holders[slots] : cur > 0 ? spec.holders[cur] : spec.holders[0]);
        }
        surface.disc(layer, { x: ball.x, y: ball.y - 24 - lift, r: 9, colour: SNOW, glow: { colour: SNOW, blur: 10 } });

        const poses = {};
        if (!hold && !finished) {
          const seat = (i) => cast[i]?.seat ?? i;
          if (flying && spec.holders[last + 1] < cast.length) poses[seat(spec.holders[last + 1])] = { armL: -2.6, armR: -2.6 };
          else if (!flying && holder < cast.length) poses[seat(holder)] = { armR: -2.6, armL: 0 };
        }

        if (hold) return { say: "Throw to the glowing caroller, then catch the ball that comes back to you", poses };
        if (finished) { sign(surface, layer, { text: "DONE!", colour: GOLD }); return { say: "The snowball is safe", poses }; }
        if (!performs || me < 0) { sign(surface, layer, { text: "WATCH", colour: INK }); return { say: "They throw and catch the snowball", poses }; }
        const near = flying && Math.abs(tick - landAt(last)) <= spec.tolerance;
        if (flying && spec.holders[last + 1] === me) {
          sign(surface, layer, { text: "CATCH!", colour: GOLD, loud: near, time });
          return { key: "act", say: "Press the button as the ball lands on you", now: near, poses };
        }
        if (!flying && holder === me) {
          const ready = tick >= throwAt(cur) - AIM;
          sign(surface, layer, { text: "THROW!", colour: GOLD, loud: ready, time });
          return { say: `Tap ${nameOf(cast, target)} to throw the ball`, now: ready, poses };
        }
        sign(surface, layer, { text: "WATCH", colour: INK });
        return { say: flying ? "The ball is flying: do not touch the button" : "Wait for the ball to come to you", poses };
      },
      unmount() { row.remove(); tally.node.remove(); },
    };
  },
};
