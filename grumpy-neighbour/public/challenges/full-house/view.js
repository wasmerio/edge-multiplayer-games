// Full House, browser half: guests walk in and out of the house; when the door shuts, tap how many are inside.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const COLOURS = ["#ff8a5c", "#7fd1ae", "#8ab4ff", "#f2c14e", "#d98cff", "#ff7f9e", "#9be15d", "#6fd6ff"];
const HOUSE = { y: 250, h: 70 };
const DOOR = [400, 470];
const SIDE = [215, 585];

function guests(surface, layer, spec, round, cursor) {
  for (const event of round.events) {
    const p = (cursor - event.at) / spec.move;
    if (p < 0 || p > 1) continue;
    const count = Math.abs(event.n);
    const from = event.door ? SIDE[1] : SIDE[0];
    const door = DOOR[event.door];
    const x = event.n > 0 ? from + (door - from) * p : door + (from - door) * p;
    for (let k = 0; k < count; k++) {
      const gx = x + (event.n > 0 ? -1 : 1) * (event.door ? -1 : 1) * k * 22;
      const gy = HOUSE.y + HOUSE.h - 14 + Math.sin(cursor * 0.5 + k) * 2;
      const colour = COLOURS[(event.look + k) % COLOURS.length];
      surface.disc(layer, { x: gx, y: gy - 14, r: 7, colour });
      surface.box(layer, { x: gx - 7, y: gy - 6, w: 14, h: 18, radius: 6, colour });
    }
  }
}

export default {
  id: "full-house",
  name: "Full House",
  hint: () => "People in, people out, all evening. Who can keep track of that?",
  how: "Guests walk into the house and some walk out again. When the door shuts, tap how many are inside.",
  button: "TAP",

  mount(io) {
    const performs = io.role === "cast";
    const tally = live("line tally");
    const pad = el("div", "fh-pad");
    const keys = Array.from({ length: 10 }, (_, digit) => {
      const key = el("button", "fh-key", String(digit));
      key.type = "button";
      key.addEventListener("click", () => choose(digit));
      pad.append(key);
      return key;
    });
    io.panel.replaceChildren(tally.node, ...(performs ? [pad] : []));
    let picked = 0;
    let round = -1;
    let open = false;
    const choose = (digit) => { if (open && !picked) picked = digit + 1; };
    const onKey = (event) => { if (/^[0-9]$/.test(event.key)) choose(Number(event.key)); };
    if (performs) window.addEventListener("keydown", onKey);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const index = Math.min(shared.round, io.spec.rounds.length - 1);
        if (index !== round) { round = index; picked = 0; }
        const target = io.spec.rounds[index];
        const cursor = hold ? 0 : shared.cursor;
        open = performs && !hold && shared.mode === 1;
        const said = (mine ?? cast[0])?.slots.said ?? 0;
        if (performs) io.signal("pick", hold || shared.mode === 0 ? 0 : picked);
        keys.forEach((key, digit) => { key.dataset.state = said === digit + 1 || picked === digit + 1 ? "chosen" : ""; key.disabled = !open || Boolean(picked); });
        tally.set(count(cast, mine, (member) => `${member.slots.right}/${io.spec.rounds.length}`));

        lane(surface, layer, { label: "ROUND", colour: GOLD });
        stretch(surface, layer, { from: index / io.spec.rounds.length, to: (index + 1) / io.spec.rounds.length, colour: GOLD });
        guests(surface, layer, io.spec, target, cursor);

        const poses = {};
        cast.forEach((member, seat) => { if (member.slots.said && shared.mode > 0) poses[seat] = { armR: -2.6, mouth: 0.4 }; });
        if (hold) return { say: "Count the guests who are inside" };
        if (shared.mode === 0) {
          sign(surface, layer, { text: "WATCH", colour: INK });
          return { say: "Count how many guests are inside", poses };
        }
        if (shared.mode === 2) {
          sign(surface, layer, { text: String(target.answer), colour: said - 1 === target.answer ? GOLD : "#ff8a5c" });
          return { say: said - 1 === target.answer ? "Right!" : `${target.answer} were inside`, poses };
        }
        sign(surface, layer, { text: performs ? "HOW MANY?" : "THEY COUNT", colour: GOLD, loud: performs && !picked, time });
        return { say: "Tap how many guests are inside", now: performs && !picked, poses };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
