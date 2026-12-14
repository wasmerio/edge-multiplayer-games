// Fuse Box, browser half: the bulbs on the lane, this player's switches in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { LANE, lamps, lane, laneX, sign } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));
const COOL = 0.55;
const FLASH = 18;
const mid = LANE.y + LANE.h / 2;

export default {
  id: "fuse-box",
  name: "Fuse Box",
  hint: () => "Some fool wired my lights. Do not ask who. Just fix them.",
  how: "Each switch flips its own secret bulbs. Tap your switches in the panel, watch what changes, and light every bulb.",
  button: "FLIP",

  mount(io) {
    const { per, houses } = io.spec;
    const performs = io.role === "cast";
    const tally = live("line tally");
    const row = el("div", "fuse-box-row");
    let presses = 0;
    let value = 0;
    let cool = 0;
    let held = true;
    let locked = null;
    const press = (k) => {
      if (held || cool > 0) return;
      presses += 1;
      value = (presses % 31) * 8 + k + 1;
      cool = COOL;
    };
    const buttons = !performs ? [] : Array.from({ length: per }, (_, k) => {
      const button = el("button", "fuse-box-switch", per > 1 ? `Switch ${k + 1}` : "Your switch");
      button.type = "button";
      button.addEventListener("click", () => press(k));
      row.append(button);
      return button;
    });
    const onKey = (event) => { if (/^[1-9]$/.test(event.key) && Number(event.key) <= per) press(Number(event.key) - 1); };
    if (performs) window.addEventListener("keydown", onKey);
    io.panel.replaceChildren(row, tally.node);

    return {
      frame({ shared, cast, mine, surface, layer, dt, hold }) {
        held = hold;
        cool = Math.max(0, cool - dt);
        if (performs && !hold) io.signal("flip", value);
        if (mine && row.dataset.mine !== mine.colour) { row.dataset.mine = mine.colour; row.style.setProperty("--fuse-box-mine", mine.colour); }
        const lock = hold || cool > 0;
        if (lock !== locked) { locked = lock; buttons.forEach((button) => { button.disabled = lock; }); }

        const index = Math.min(shared.house, houses.length - 1);
        const house = houses[index];
        const full = (1 << house.bulbs) - 1;
        // Before the first tick nothing is published yet: the spec knows how the house starts.
        const lit = hold || (shared.flips === 0 && shared.lit === 0) ? full ^ house.dark : shared.lit;
        const flashing = !hold && shared.last > 0 && shared.age < FLASH;
        const owner = flashing ? cast[Math.floor((shared.last - 1) / per)] : null;
        const wires = flashing ? house.wires[shared.last - 1] : 0;
        let dark = 0;

        lane(surface, layer, { label: houses.length > 1 ? `${index + 1} OF ${houses.length}` : "LIGHTS", colour: INK });
        for (let b = 0; b < house.bulbs; b++) {
          const x = laneX((b + 0.5) / house.bulbs);
          if (lit & (1 << b)) surface.disc(layer, { x, y: mid, r: 12, colour: GOLD, glow: { colour: GOLD, blur: 14 } });
          else { dark += 1; surface.disc(layer, { x, y: mid, r: 10, colour: INK, stroke: 3, alpha: 0.4 }); }
          if (wires & (1 << b)) surface.disc(layer, { x, y: mid, r: 17, colour: owner?.colour ?? INK, stroke: 4 });
        }
        lamps(surface, layer, { cast, lit: (member) => member === owner });
        tally.set(`${count(cast, mine, (member) => `${member.slots.count} flips`)} · best ${house.par}`);

        const poses = owner ? { [owner.seat]: { armR: 2.6, bob: 4 } } : {};
        if (!dark) {
          sign(surface, layer, { text: "ALL LIT!", colour: GOLD });
          return { say: index + 1 < houses.length ? "All lit! The next house is coming" : "The whole house is lit", poses };
        }
        sign(surface, layer, { text: `${dark} DARK`, colour: INK });
        if (!performs) return { say: "They hunt for the right switches", poses };
        if (hold) return { say: "Each switch flips secret bulbs: light them all" };
        if (per === 1) return { key: "act", say: "Flip your switch, watch the bulbs, talk it over", now: cool <= 0, poses };
        return { say: io.touch ? "Tap a switch, watch which bulbs flip" : `Click a switch or press 1 to ${per}: watch which bulbs flip`, now: cool <= 0, poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
        row.remove();
        tally.node.remove();
      },
    };
  },
};
