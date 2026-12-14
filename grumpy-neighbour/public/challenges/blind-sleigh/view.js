// Blind Sleigh, browser half: three rows in the fog; the driver steers, the lookout sees the chimneys and calls the row.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { cursor, lane, mark, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const ROWS = [236, 272, 308];
const WORDS = ["TOP", "MIDDLE", "BOTTOM"];
const SLEIGH_X = 260;
const SPEED = 3;
const SOLO_SIGHT = 45;
const BRICK = "#9c4a3a";

export default {
  id: "blind-sleigh",
  name: "Blind Sleigh",
  hint: () => "Thick fog tonight. One of you steers, the other has the eyes.",
  how: "Steer up or down into each chimney's gap. With a partner, the lookout calls the gap; alone, the fog lifts just before it.",
  button: "STEER",

  mount(io) {
    const tally = live("line tally");
    const pad = el("div", "sleigh-pad");
    io.panel.replaceChildren(tally.node);
    const performs = io.role === "cast";
    let row = io.spec.start;
    const move = (to) => { row = Math.max(0, Math.min(2, to)); };
    const onKey = (event) => {
      if (event.key === "ArrowUp" || event.key === "w") move(row - 1);
      else if (event.key === "ArrowDown" || event.key === "s") move(row + 1);
      else return;
      event.preventDefault();
    };
    if (performs) {
      window.addEventListener("keydown", onKey);
      if (io.touch) {
        ["UP", "DOWN"].forEach((label, i) => {
          const button = el("button", "sleigh-btn", label);
          button.type = "button";
          button.addEventListener("pointerdown", () => move(row + (i ? 1 : -1)));
          pad.append(button);
        });
        io.panel.append(pad);
      }
    }

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const tick = hold ? 0 : shared.tick;
        const driving = performs && Boolean(mine) && cast[Math.min(shared.driver, cast.length - 1)] === mine;
        if (!driving) row = shared.row;
        else if (!hold) io.signal("row", row + 1);
        const solo = cast.length < 2;
        const spec = io.spec;
        const cleared = spec.chimneys.filter((_, i) => shared.mask & (1 << i)).length;
        tally.set(`${cleared}/${spec.chimneys.length} cleared`);

        lane(surface, layer, { label: "SLEIGH", colour: GOLD });
        stretch(surface, layer, { from: 0, to: Math.max(0.01, tick / spec.total), colour: GOLD, alpha: 0.6 });
        spec.chimneys.forEach((chimney, i) => {
          mark(surface, layer, { at: chimney.at / spec.total, state: (shared.mask & (1 << i)) ? "done" : i < shared.next ? "past" : "todo", time });
        });
        cursor(surface, layer, { at: tick / spec.total });

        ROWS.forEach((y) => surface.box(layer, { x: 200, y: y - 14, w: 440, h: 28, radius: 8, colour: "rgba(8, 12, 28, 0.55)" }));
        let call = -1;
        let near = false;
        spec.chimneys.forEach((chimney, i) => {
          const ahead = chimney.at - tick;
          if (i < shared.next && ahead < -10) return;
          if (!hold && i === shared.next) { call = chimney.gap; near = ahead < (solo ? SOLO_SIGHT : 70); }
          const x = SLEIGH_X + ahead * SPEED;
          if (x < 190 || x > 630) return;
          if (solo ? ahead >= SOLO_SIGHT : driving) return;
          ROWS.forEach((y, r) => { if (r !== chimney.gap) surface.box(layer, { x: x - 12, y: y - 14, w: 24, h: 28, radius: 4, colour: BRICK }); });
        });

        const y = ROWS[row];
        surface.ellipse(layer, { x: SLEIGH_X, y, rx: 26, ry: 11, colour: WARM, stroke: 3 });
        surface.disc(layer, { x: SLEIGH_X - 6, y: y - 12, r: 8, colour: GOLD });
        if (driving && !solo) surface.box(layer, { x: SLEIGH_X + 36, y: 220, w: 604 - SLEIGH_X, h: 104, radius: 12, colour: "#e8eef5", alpha: 0.9 });

        const poses = {};
        for (const member of cast) {
          const lift = member === cast[Math.min(shared.driver, cast.length - 1)] ? (1 - row) * 0.6 : 0;
          poses[member.seat] = { armL: -1.2 + lift, armR: 1.2 - lift, bob: Math.sin(time * 6) * 0.3 };
        }

        if (hold) {
          sign(surface, layer, { text: "READY…", colour: INK });
          return { say: solo ? "Steer into the gap when the fog lifts" : "Driver steers, lookout calls the gap", poses };
        }
        if (driving && !solo) {
          sign(surface, layer, { text: "LISTEN", colour: INK });
          return { say: "Steer with the arrow keys: do what the lookout says", poses };
        }
        if (solo) {
          sign(surface, layer, { text: near && call >= 0 ? WORDS[call] : "FOG", colour: near ? GOLD : INK, loud: near, time });
          return { say: "Steer up or down into the gap of the next chimney", now: near, poses };
        }
        if (performs) {
          sign(surface, layer, { text: call >= 0 && near ? `SAY: ${WORDS[call]}` : "WATCH", colour: GOLD, loud: near, time });
          return { say: "Call the row for the driver: say where the gap is", now: near, poses };
        }
        sign(surface, layer, { text: "FOG", colour: INK });
        return { say: "One steers, one calls the chimneys", poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
        pad.remove();
      },
    };
  },
};
