// Cookie Jar, browser half: the tray of cookies flashes on the board, then the climbing counter is the big word.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK, PINE, WARM } from "../../art/theme.js";
import { cursor, lamps, lane, sign, stretch } from "../../kit/widgets.js";
import { GRID } from "./rules.js";

const TRAY = { x: 200, y: 68, w: 400, h: 162 };
const BACK = "rgba(8, 12, 28, 0.72)";
const DOUGH = "#c98a4b";
const CHIP = "#5a3620";
const CHIPS = [[-3, -3], [4, 1], [-2, 4]];
const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 5 : 11;
  return { x: Math.sin((i * Math.PI) / 5) * r, y: -Math.cos((i * Math.PI) / 5) * r };
});

function cookie(surface, layer, x, y, alpha) {
  surface.disc(layer, { x, y, r: 10, colour: DOUGH, alpha });
  surface.disc(layer, { x, y, r: 10, colour: CHIP, stroke: 2, alpha: alpha * 0.7 });
  for (const [dx, dy] of CHIPS) surface.disc(layer, { x: x + dx, y: y + dy, r: 1.8, colour: CHIP, alpha });
}

// The tray: shut with a question mark, or open with every cookie (and star) of the spec on it.
function tray(surface, layer, spec, { open, alpha = 1 }) {
  surface.box(layer, { ...TRAY, radius: 16, colour: BACK });
  surface.box(layer, { ...TRAY, radius: 16, colour: open ? WARM : INK, stroke: 2, alpha: 0.7 });
  if (!open) {
    surface.text(layer, { x: TRAY.x + TRAY.w / 2, y: TRAY.y + TRAY.h / 2, value: "?", size: 84, weight: 900, align: "center", baseline: "middle", colour: INK, alpha: 0.5 });
    return;
  }
  const w = TRAY.w / GRID.cols;
  const h = TRAY.h / GRID.rows;
  for (const spot of spec.spots) {
    const x = TRAY.x + ((spot.cell % GRID.cols) + 0.5) * w + spot.dx;
    const y = TRAY.y + (Math.floor(spot.cell / GRID.cols) + 0.5) * h + spot.dy;
    if (spot.star) surface.poly(layer, { points: STAR.map((p) => ({ x: x + p.x, y: y + p.y })), colour: GOLD, alpha });
    else cookie(surface, layer, x, y, alpha);
  }
}

export default {
  id: "cookie-jar",
  name: "Cookie Jar",
  hint: () => "Someone has been at my cookie jar. How many are left, roughly?",
  how: "Cookies flash up, too quick to count. Then a counter climbs: press when it shows your guess.",
  button: "GUESS",

  mount(io) {
    const spec = io.spec;
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    const performs = io.role === "cast";
    const what = spec.stars ? "round cookies" : "cookies";

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const over = !hold && shared.over === 1;
        const flashing = !hold && !over && shared.t >= spec.lead && shared.t < spec.lead + spec.flash;
        const counting = !hold && !over && shared.n > 0;
        const guess = mine?.slots.guess ?? 0;
        if (performs && !hold) io.signal("guess", counting ? shared.n : 0);

        const each = (member) => (over ? member.slots.guess || "no guess" : !member.slots.guess ? "…" : member === mine ? member.slots.guess : "✓");
        tally.set(count(cast, mine, each) + (over ? ` · there were ${spec.count}` : ""));
        const poses = {};
        for (const member of cast) poses[member.seat] = member.slots.guess ? { armR: 2.6, mouth: 0.5 } : flashing ? { mouth: 0.8 } : {};

        if (over) {
          tray(surface, layer, spec, { open: true, alpha: 0.6 });
          sign(surface, layer, { text: `${spec.count}!`, colour: GOLD });
          const who = cast.length > 1 ? "The party" : mine ? "You" : "They";
          const said = shared.said ? `${who} said ${Math.round(shared.avg) / 10}` : "Nobody guessed";
          return { say: `There were ${spec.count} ${what}. ${said}`, poses };
        }
        if (!counting) {
          tray(surface, layer, spec, { open: flashing });
          if (hold) return { say: spec.stars ? "Count the round cookies, not the stars" : "Cookies flash up: guess how many", poses };
          if (flashing) return { say: spec.stars ? "Look! Round cookies only, not the stars" : "Look! How many cookies?", poses };
          return { say: shared.t < spec.lead ? "Watch the tray: here they come" : `How many ${what} was that?`, poses };
        }

        const at = shared.n / spec.top;
        lane(surface, layer, { label: "COUNT", colour: GOLD });
        stretch(surface, layer, { from: 0, to: at, colour: GOLD, alpha: 0.45 });
        cursor(surface, layer, { at, colour: GOLD });
        if (cast.length > 1) lamps(surface, layer, { cast, lit: (member) => member.slots.guess > 0 });
        if (!mine) {
          sign(surface, layer, { text: String(shared.n), colour: INK });
          return { say: "They press when it shows their guess", poses };
        }
        if (guess) {
          sign(surface, layer, { text: String(guess), colour: PINE });
          return { say: `Your guess is ${guess}. Now the jar opens…`, poses };
        }
        sign(surface, layer, { text: String(shared.n), colour: GOLD, loud: true, time });
        return { key: "act", say: `Press when it shows how many ${what} you saw`, poses };
      },
      unmount() {},
    };
  },
};
