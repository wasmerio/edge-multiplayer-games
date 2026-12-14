// Santa's List, browser half: the list shows on the board, hides, and comes back gift by gift as the cast types it.
import { el, live, tally as each } from "../../kit/panel.js";
import { GOLD, INK, PINE } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";
import { sealOf } from "./rules.js";

const MISS = "#ff8a5c";
const BACK = "rgba(8, 12, 28, 0.72)";
const bits = (mask) => { let n = 0; for (let rest = mask; rest; rest >>= 1) n += rest & 1; return n; };

// The same word, or one letter wrong, missing or too many.
function near(gift, typed) {
  if (Math.abs(gift.length - typed.length) > 1) return false;
  let i = 0;
  while (i < gift.length && gift[i] === typed[i]) i++;
  if (gift.length === typed.length) return gift.slice(i + 1) === typed.slice(i + 1);
  return gift.length > typed.length ? gift.slice(i + 1) === typed.slice(i) : gift.slice(i) === typed.slice(i + 1);
}

// One plate per gift: its name while the list shows and once it is found, a question mark between.
function plates(surface, layer, gifts, found, shown) {
  const cols = Math.min(4, gifts.length);
  gifts.forEach((gift, i) => {
    const x = 400 + ((i % cols) - (cols - 1) / 2) * 104;
    const y = 226 + Math.floor(i / cols) * 32;
    const got = (found >> i) & 1;
    surface.box(layer, { x: x - 48, y, w: 96, h: 26, radius: 8, colour: BACK });
    surface.box(layer, { x: x - 48, y, w: 96, h: 26, radius: 8, colour: got ? GOLD : INK, stroke: 2, alpha: got ? 1 : 0.5 });
    surface.text(layer, { x, y: y + 14, value: got || shown ? gift : "?", size: 16, weight: 800, align: "center", baseline: "middle", colour: got ? GOLD : INK, alpha: got || shown ? 1 : 0.5 });
  });
}

export default {
  id: "santas-list",
  name: "Santa's List",
  hint: () => "I read you my list once. Once! What was on it?",
  how: "A list of gifts shows, then hides. Type every gift you remember, each followed by Space.",
  button: "TYPE",

  mount(io) {
    const { gifts, key, show, open } = io.spec;
    const full = (1 << gifts.length) - 1;
    const performs = io.role === "cast";
    const tally = live("line tally");
    io.panel.replaceChildren(tally.node);
    let word = "";
    let mine = 0;
    let pooled = 0;
    let typing = false;
    let note = null;

    const finish = () => {
      const typed = word.toLowerCase();
      word = "";
      if (typed.length < 3) return;
      const fits = (taken) => gifts.findIndex((gift, i) => !((taken >> i) & 1) && near(gift, typed));
      const at = gifts.indexOf(typed) >= 0 ? gifts.indexOf(typed) : fits(mine | pooled) >= 0 ? fits(mine | pooled) : fits(0);
      if (at < 0) note = { text: `NOT ${typed.toUpperCase()}`, colour: MISS, left: 0.8 };
      else if (((mine | pooled) >> at) & 1) note = { text: "GOT THAT ONE", colour: INK, left: 0.8 };
      else { mine |= 1 << at; note = { text: `${gifts[at].toUpperCase()} ✓`, colour: PINE, left: 0.8 }; }
    };
    let field = null;
    const onKey = (event) => {
      if (!typing || event.ctrlKey || event.metaKey || event.altKey || event.target === field) return;
      const char = event.key.length === 1 ? event.key : event.code === "Space" ? " " : /^Key([A-Z])$/.exec(event.code)?.[1] ?? "";
      if (char === " " || event.key === "Enter") finish();
      else if (event.key === "Backspace") word = word.slice(0, -1);
      else if (/^[a-z]$/i.test(char) && word.length < 12) word += char;
    };
    if (performs) {
      window.addEventListener("keydown", onKey);
      if (io.touch) {
        field = Object.assign(el("input", "typing"), { type: "text", autocomplete: "off", spellcheck: false, placeholder: "tap here to type" });
        field.setAttribute("autocapitalize", "off");
        field.addEventListener("input", () => {
          const done = /\s$/.test(field.value);
          word = typing ? field.value.replace(/[^a-z]/gi, "").slice(0, 12) : "";
          if (done || !typing) field.value = "";
          if (done) finish();
        });
        field.addEventListener("keydown", (event) => { if (event.key === "Enter") { field.value = ""; finish(); } });
        io.panel.append(field);
      }
    }

    return {
      frame({ shared, cast, surface, layer, time, dt, hold }) {
        const tick = hold ? 0 : shared.tick;
        pooled = hold ? 0 : shared.found;
        const found = pooled | mine;
        const all = !hold && found === full;
        const showing = !hold && tick < show;
        const waiting = !hold && !showing && tick < open;
        typing = performs && !hold && !showing && !waiting && !all;
        if (performs && !hold) { io.signal("found", mine); io.signal("seal", sealOf(key, mine)); }
        if (note && (note.left -= dt) <= 0) note = null;
        tally.set(`Found together ${bits(found)}/${gifts.length}${cast.length > 1 ? ` · ${each(cast, cast.find((member) => member.seat === io.seat) ?? null, (member) => bits(member.slots.found))}` : ""}`);

        lane(surface, layer, { label: hold ? "LIST" : showing ? "READ" : waiting ? "WAIT" : "FOUND", colour: showing ? INK : GOLD });
        if (showing) stretch(surface, layer, { from: 0, to: 1 - tick / show, colour: INK });
        else if (waiting) stretch(surface, layer, { from: 0, to: (tick - show) / (open - show), colour: GOLD, alpha: 0.5 });
        else if (found) stretch(surface, layer, { from: 0, to: bits(found) / gifts.length, colour: GOLD });
        plates(surface, layer, gifts, found, showing);

        const wiggle = Math.sin(time * 16) * 0.35;
        const pose = showing || waiting ? { armR: 2.3 } : all ? { armL: 2.6, armR: 2.6, mouth: 1 } : { armL: 1.1 + wiggle, armR: 1.1 - wiggle };
        const poses = hold ? {} : Object.fromEntries(cast.map((member) => [member.seat, pose]));
        if (hold) return { say: "A list of gifts shows, then hides: remember it" };
        if (showing) {
          sign(surface, layer, { text: "REMEMBER!", colour: INK });
          return { say: "Remember these gifts: the list will hide", poses };
        }
        if (waiting) {
          sign(surface, layer, { text: "WAIT…", colour: INK });
          return { say: "Keep the gifts in your head…", poses };
        }
        if (all) {
          sign(surface, layer, { text: "ALL FOUND!", colour: GOLD });
          return { say: "Every gift is back on the list", poses };
        }
        if (!performs) {
          sign(surface, layer, { text: "TYPING…", colour: INK });
          return { say: "They type the gifts they remember", poses };
        }
        if (note) sign(surface, layer, { text: note.text, colour: note.colour });
        else if (word) sign(surface, layer, { text: `${word.toUpperCase()}_`, colour: GOLD });
        else sign(surface, layer, { text: "TYPE!", colour: GOLD, loud: true, time });
        return { say: io.touch ? "Tap the box, type a gift you remember, then the space bar" : "Type a gift you remember, then press Space", now: !word, poses };
      },
      unmount() {
        window.removeEventListener("keydown", onKey);
        field?.remove();
      },
    };
  },
};
