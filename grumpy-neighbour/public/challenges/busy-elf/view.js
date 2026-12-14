// Busy Elf, browser half: the labels in the panel, the next key as the big word, a gauge for how much the elf moves.
import { code } from "./rules.js";
import { el, live, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { gauge, lane, mark, sign, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
// How long one key stays on the wire, so that the host sees every press.
const KEY_SECONDS = 0.07;
const STAND = "so Space stands in for it: hold it down while you type.";

export default {
  id: "busy-elf",
  name: "Busy Elf",
  hint: () => "Elves never sit still at the workbench.",
  how: "Type the labels for the presents, and keep moving while you type: bob, sway or nod. Sit still and the keys bounce.",
  button: "WIGGLE",

  mount(io) {
    const list = el("p", "wish");
    const chars = [];
    io.spec.words.forEach((word, i) => {
      if (i) list.append(" ");
      const tag = el("span", "word");
      for (const char of word) chars.push(tag.appendChild(el("span", "ch", char)));
      list.append(tag);
    });
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(list, state.node, tally.node);
    const performs = io.role === "cast";
    const total = io.spec.total;
    const queue = [];
    let field = null;
    let preview = null;
    const press = (char) => {
      const key = code(char.toLowerCase());
      if (key >= 1 && key <= 26 && queue.length < 6) queue.push(key);
    };
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.target === field) return;
      const char = event.key.length === 1 ? event.key : /^Key([A-Z])$/.exec(event.code)?.[1] ?? "";
      if (char) press(char);
    };
    if (performs) {
      io.sensors.open("motion");
      window.addEventListener("keydown", onKey);
      if (io.touch) {
        field = Object.assign(el("input", "typing"), { type: "text", autocomplete: "off", spellcheck: false, placeholder: "tap here to type" });
        field.setAttribute("autocapitalize", "off");
        field.addEventListener("input", () => { for (const char of field.value) press(char); field.value = ""; });
        io.panel.append(field);
      }
    }
    let key = 0;
    let sent = 0;
    let since = 1;
    let drawn = -1;
    let bounced = -1;
    let flash = 0;

    return {
      frame({ cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const ready = status === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        const blind = !ready || got.picture === "none" || got.picture === "dark" || got.picture === "gone";
        if (ready && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        if (performs && hold) queue.length = 0;
        if (performs && !hold) {
          since += dt;
          if (queue.length && since >= KEY_SECONDS) { key = queue.shift(); sent = (sent + 1) % 256; since = 0; }
          io.signal("key", key);
          io.signal("count", sent);
          io.signal("motion", got.motion ?? 0);
        }
        state.set(!performs ? ""
          : ready && blind ? `Your camera shows no picture, ${STAND}`
          : ready ? "Your camera is on. Nothing leaves this device but how much you move."
            : status === "opening" ? "Allow the camera when the browser asks…"
              : `Your camera is off, ${STAND}`);

        const shown = mine ?? cast[0];
        const typed = shown?.slots.typed ?? 0;
        const moving = !hold && shown?.slots.moving === 1;
        if (typed !== drawn) {
          drawn = typed;
          chars.forEach((span, i) => { span.dataset.state = i < typed ? "done" : i === typed ? "next" : "todo"; });
        }
        const bounce = shown?.slots.bounce ?? 0;
        if (bounce !== bounced) { if (bounced >= 0) flash = 0.25; bounced = bounce; }
        flash = Math.max(0, flash - dt);
        const wrong = flash > 0 ? "1" : "0";
        if (list.dataset.wrong !== wrong) list.dataset.wrong = wrong;
        tally.set(count(cast, mine, (member) => `${member.slots.typed}/${total}`));

        lane(surface, layer, { label: "LABELS", colour: GOLD });
        if (typed > 0) stretch(surface, layer, { from: 0, to: typed / total, colour: GOLD, alpha: 0.6 });
        let end = 0;
        for (const word of io.spec.words) {
          end += word.length;
          mark(surface, layer, { at: (end - 0.5) / total, state: typed >= end ? "done" : "todo", time: 0 });
        }
        if (shown) gauge(surface, layer, { value: shown.slots.level / 255, line: io.spec.line / 255, label: mine ? "you" : "" });

        // A moving elf bobs and types; a still one stands with its arms down.
        const poses = {};
        for (const member of cast) {
          const t = time + member.seat;
          poses[member.seat] = member.slots.moving === 1
            ? { armL: 1.3 + Math.sin(t * 15) * 0.4, armR: 1.3 + Math.cos(t * 15) * 0.4, bob: Math.abs(Math.sin(t * 8)) * 9, walk: true }
            : { armL: 0.25, armR: 0.25, bob: 0 };
        }

        const next = io.spec.text[typed];
        if (!next) {
          sign(surface, layer, { text: "DONE!", colour: GOLD });
          return { say: "Every present has its label", poses };
        }
        const name = next.toUpperCase();
        if (!mine) {
          sign(surface, layer, { text: moving ? "TYPING…" : "SITTING STILL", colour: moving ? GOLD : INK });
          return { say: "They type the labels, and must keep moving", poses };
        }
        if (hold) {
          sign(surface, layer, { text: name, colour: GOLD });
          return { say: "Keep moving while you type the labels", poses };
        }
        if (!moving) {
          sign(surface, layer, { text: "WIGGLE!", colour: MISS, loud: true, time });
          return blind
            ? { key: "act", say: "Hold it down: the keys bounce while you sit still", now: true, poses }
            : { say: "Bob, sway or nod: the keys bounce while you sit still", now: true, poses };
        }
        sign(surface, layer, { text: name, colour: flash > 0 ? MISS : GOLD, loud: true, time });
        return { say: `Keep moving and type the letter ${name}`, now: true, poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
        preview?.remove();
        field?.remove();
      },
    };
  },
};
