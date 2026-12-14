// Snow Charades, browser half: a puppet acts the word on the board, the guessers tap it among word buttons in the panel.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { puppet } from "../../art/puppet.js";
import { GOLD, INK, PALETTE, PINE } from "../../art/theme.js";
import { lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

const PI = Math.PI;
const MOVE = {
  WAVING: (t) => ({ armL: 0.2, armR: 2.7 + Math.sin(t * 7) * 0.5 }),
  CONDUCTING: (t) => ({ armL: 1.5 + Math.sin(t * 10 + PI) * 0.25, armR: 1.5 + Math.sin(t * 10) * 0.25 }),
  CLAPPING: (t) => ({ armL: 1.3 + Math.sin(t * 12) * 0.4, armR: 1.3 + Math.sin(t * 12) * 0.4 }),
  JUMPING: (t) => ({ armL: 2.6, armR: 2.6, bob: Math.abs(Math.sin(t * 6)) * 14, mouth: 0.5 }),
  SHIVERING: (t) => ({ armL: 0.5 + Math.sin(t * 40) * 0.15, armR: 0.5 - Math.sin(t * 40) * 0.15, bob: Math.sin(t * 35) * 1.5, mouth: 0.3 }),
  SLEEPING: (t) => ({ armL: 0.15, armR: 0.15, bob: Math.sin(t * 2) * 2, mouth: 0.5 + Math.sin(t * 2) * 0.4 }),
  SHOVELLING: (t) => ({ armL: 1 + Math.sin(t * 5) * 0.7, armR: 1 - Math.sin(t * 5) * 0.7, bob: Math.abs(Math.sin(t * 5)) * 3 }),
  BOWING: (t) => ({ armL: 0.2, armR: 0.2, bob: 14 * (0.5 - 0.5 * Math.cos(t * 3)) }),
};
const keyed = (word) => word.replace(/ /g, "-");

// The pose for a word, a little way into it: the first part of a scene, then the second.
function pose(word, into, span, time) {
  const parts = word.split(" THEN ");
  const part = parts[Math.min(parts.length - 1, Math.floor((into / span) * parts.length))];
  return (MOVE[part] ?? MOVE.WAVING)(time);
}

export default {
  id: "snow-charades",
  name: "Snow Charades",
  hint: () => "No talking. Show me instead. You can all see each other, I hope?",
  how: "One of you acts a word without a sound. The others tap that word before the bar fills.",
  button: "GUESS",

  mount(io) {
    const line = live("line tally");
    const secret = el("p", "snowc-secret");
    const row = el("div", "snowc-options");
    io.panel.replaceChildren(secret, row, line.node);
    let shown = -1;
    let pick = 0;
    let lock = 0;
    let buttons = [];

    const choose = (i) => { if (pick === 0 && !guessing()) return; pick = i + 1; lock = (lock + 1) & 255; };
    const guessing = () => io.role === "cast";
    const onKey = (event) => {
      const i = Number(event.key) - 1;
      if (i >= 0 && i < buttons.length && pick === 0) choose(i);
    };
    window.addEventListener("keydown", onKey);

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const index = Math.min(shared.word, io.spec.rounds.length - 1);
        const round = io.spec.rounds[index];
        const actor = shared.actor - 1;
        const me = mine ? cast.indexOf(mine) : -1;
        const acting = mine && me === actor;
        if (index !== shown) {
          shown = index;
          pick = 0;
          buttons = round.options.map((word, i) => {
            const button = el("button", "snowc-option", word);
            button.type = "button";
            button.prepend(el("span", "snowc-num", String(i + 1)));
            button.addEventListener("click", () => { if (pick === 0 && mine && !acting) choose(i); });
            return button;
          });
          row.replaceChildren(...buttons);
        }
        const result = mine ? mine.slots.seen : 0;
        const locked = pick !== 0 || result !== 0;
        buttons.forEach((button, i) => {
          button.disabled = !mine || acting || locked || hold;
          const state = pick === i + 1 ? (result === 1 ? "wrong" : result === 2 ? "right" : "chosen") : "";
          if (button.dataset.state !== state) button.dataset.state = state;
        });
        secret.textContent = acting ? round.word : "";
        secret.hidden = !acting;
        row.hidden = Boolean(acting);
        line.set(count(cast, mine, (member) => `${member.slots.right}/${io.spec.rounds.length}`));
        if (mine && !hold) { io.signal("pick", pick); io.signal("lock", lock); }

        const open = !hold && shared.into < io.spec.span;
        lane(surface, layer, { label: "TIME", colour: open ? GOLD : INK });
        if (open) stretch(surface, layer, { from: 0, to: shared.into / io.spec.span, colour: GOLD, alpha: 0.85 });
        const who = cast[actor];
        puppet(surface, layer, {
          x: 400, y: 300, colour: who?.colour ?? PALETTE[5], me: Boolean(acting),
          pose: hold || !open ? {} : pose(round.word, shared.into, io.spec.span, time), time,
        });
        const poses = {};
        if (who && open && !hold) poses[who.seat] = pose(round.word, shared.into, io.spec.span, time);

        if (hold) { sign(surface, layer, { text: "WATCH", colour: INK }); return { say: "One of you acts a word, the rest guess it", poses }; }
        if (acting) {
          sign(surface, layer, { text: round.word, colour: GOLD, loud: open, time });
          return { say: "Act it out. No sounds, no words", poses };
        }
        if (!mine) { sign(surface, layer, { text: "GUESSING…", colour: INK }); return { say: "They guess the charade", poses }; }
        if (result === 2) sign(surface, layer, { text: "YES!", colour: PINE });
        else if (result === 1) sign(surface, layer, { text: "NOT THAT", colour: INK });
        else sign(surface, layer, { text: open ? "WHAT IS IT?" : "…", colour: GOLD, loud: open && !locked, time });
        return { say: locked ? "Wait for the next charade" : `Tap the word ${who ? "they act" : "the neighbour acts"}${io.touch ? "" : " (keys 1 to 4)"}`, now: open && !locked, poses };
      },
      unmount() { window.removeEventListener("keydown", onKey); },
    };
  },
};
