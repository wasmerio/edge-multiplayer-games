// Follow the Robin, browser half: the robin on its branch and the rail in the panel, the chase on the lane.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { DARK, GOLD, INK } from "../../art/theme.js";
import { LANE, lane, laneX, sign, stretch } from "../../kit/widgets.js";
import { robinAt } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

const PAD = 18;
const MISS = "#ff8a5c";
const mid = LANE.y + LANE.h / 2;

// The robin on the lane, looking the way it flies.
function bird(surface, layer, x, way) {
  surface.trail(layer, { x: x + way * 10, y: mid - 3 }, { x: x + way * 18, y: mid - 1 }, { colour: GOLD, width: 4 });
  surface.disc(layer, { x, y: mid, r: 13, colour: "#7a5236" });
  surface.disc(layer, { x: x + way * 4, y: mid + 4, r: 8, colour: "#e8553a" });
  surface.disc(layer, { x: x + way * 6, y: mid - 5, r: 2, colour: DARK });
}

// Sets one style value of a node, only when it changed.
const styled = (node, name) => { let last = null; return (value) => { if (value !== last) { last = value; node.style.setProperty(name, String(value)); } }; };

export default {
  id: "follow-the-robin",
  name: "Follow the Robin",
  hint: () => "That robin never sits still. Keep an eye on it for me.",
  how: "A robin glides along the branch. Slide your finger or the mouse pointer along the rail and stay right below it.",
  button: "FOLLOW",

  mount(io) {
    const performs = io.role === "cast";
    const rail = el("div", "follow-the-robin-rail");
    const box = el("div", "follow-the-robin-box");
    const thumb = el("div", "follow-the-robin-thumb");
    box.append(el("div", "follow-the-robin-branch"), el("div", "follow-the-robin-bird"), rail, el("div", "follow-the-robin-zone"), thumb);
    const tally = live("line tally");
    io.panel.replaceChildren(box, tally.node);
    box.style.setProperty("--pad", `${PAD}px`);
    box.style.setProperty("--reach", String((2 * io.spec.reach) / 255));
    const setRobin = styled(box, "--x");
    const setAt = styled(box, "--at");
    const setWay = styled(box, "--way");

    const pointer = { on: false, at: 0 };
    const move = (event) => {
      const rect = box.getBoundingClientRect();
      pointer.at = Math.round(255 * Math.max(0, Math.min(1, (event.clientX - rect.left - PAD) / Math.max(1, rect.width - 2 * PAD))));
      pointer.on = true;
    };
    const leave = () => { pointer.on = false; };
    if (performs) {
      box.dataset.live = "1";
      box.addEventListener("pointerdown", (event) => { if (event.pointerType !== "mouse") box.setPointerCapture?.(event.pointerId); move(event); });
      box.addEventListener("pointermove", move);
      box.addEventListener("pointerleave", leave);
      box.addEventListener("pointercancel", leave);
      box.addEventListener("pointerup", (event) => { if (event.pointerType !== "mouse") leave(); });
    }
    let before = robinAt(io.spec, 0);
    let way = 1;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const robin = hold ? robinAt(io.spec, 0) : shared.robin;
        if (robin !== before) { way = robin > before ? 1 : -1; before = robin; }
        if (performs && !hold) { io.signal("at", pointer.at); io.signal("on", pointer.on ? 1 : 0); }
        // The rail shows this player's own pointer at once, and otherwise what the host heard.
        const local = performs && pointer.on;
        const shown = mine ?? cast[0];
        const state = hold ? (local ? 1 : 0) : Math.max(shown?.slots.state ?? 0, local ? 1 : 0);
        setRobin(robin / 255);
        setWay(way);
        setAt((local ? pointer.at : shown?.slots.at ?? 0) / 255);
        if (box.dataset.state !== String(state)) box.dataset.state = String(state);
        tally.set(count(cast, mine, (member) => `${member.slots.share}%`));

        lane(surface, layer, { label: "BRANCH", colour: INK });
        stretch(surface, layer, { from: (robin - io.spec.reach) / 255, to: (robin + io.spec.reach) / 255, colour: GOLD, alpha: 0.3 });
        bird(surface, layer, laneX(robin / 255), way);
        const poses = {};
        for (const member of cast) {
          const near = !hold && member.slots.state === 2;
          const at = member === mine && local ? pointer.at : member.slots.at;
          const on = member.slots.state > 0 || (member === mine && local);
          surface.disc(layer, { x: laneX(at / 255), y: LANE.y + LANE.h + 16, r: near ? 10 : 7, colour: member.colour, alpha: near ? 1 : on ? 0.7 : 0.3, glow: near ? { colour: member.colour, blur: 12 } : undefined });
          if (on) poses[member.seat] = { armR: 0.6 + (at / 255) * 1.9, bob: near ? Math.abs(Math.sin(time * 6 + member.seat)) * 3 : 0 };
        }

        const how = io.touch ? "Slide your finger along the rail, under the robin" : "Move the pointer along the rail, under the robin";
        if (hold) return { say: how, poses };
        if (!mine) {
          sign(surface, layer, { text: "FOLLOW…", colour: INK });
          return { say: "They follow the robin along the branch", poses };
        }
        if (state === 2) {
          sign(surface, layer, { text: "ON IT!", colour: GOLD });
          return { say: "Stay right under the robin", poses };
        }
        sign(surface, layer, { text: state === 1 ? "CATCH UP!" : "ON THE RAIL!", colour: state === 1 ? MISS : INK, loud: true, time });
        return { say: state === 1 ? "Catch up: get right under the robin" : how, now: true, poses };
      },
      unmount() { box.remove(); tally.node.remove(); },
    };
  },
};
