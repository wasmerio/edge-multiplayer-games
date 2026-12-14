// Read It Out, browser half: the reader sees the card, the typist sees blanks that fill in as they type.
import { el, live, sheet } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { cursor, lane, sign, stretch } from "../../kit/widgets.js";
import { FLASH, revealed } from "./rules.js";

sheet(new URL("./style.css", import.meta.url));

export default {
  id: "read-it-out",
  name: "Read It Out",
  hint: () => "I am hard of hearing, so speak up and spell it.",
  how: "One of you reads the card aloud, the other types what they hear. Alone, the card flashes and you type it from memory.",
  button: "TYPE",

  mount(io) {
    const cards = io.spec.cards;
    const board = el("p", "read-it-out-card");
    const note = live("line tally");
    io.panel.replaceChildren(board, note.node);
    const performs = io.role === "cast";
    if (performs && io.touch) io.panel.append(io.sensors.element("text"));
    let opened = -1;
    let drawn = "";
    let misses = 0;
    let flash = 0;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const index = Math.min(shared.card ?? 0, cards.length - 1);
        const card = cards[index];
        const text = card.text;
        const solo = cast.length <= 1;
        const typist = cast[shared.typist ?? 0] ?? cast[0];
        const reader = solo ? null : cast.find((member) => member !== typist);
        const typing = performs && Boolean(mine) && mine === typist;
        const at = hold ? 0 : shared.at ?? 0;
        const flashing = solo && !hold && at < FLASH;

        if (typing && !hold && !flashing && opened !== index) { opened = index; misses = 0; io.sensors.open("text", { target: text }); }
        const local = typing && opened === index && io.sensors.status("text") === "ready" ? io.sensors.read("text") : null;
        if (performs && !hold) {
          io.signal("card", opened + 1);
          io.signal("right", local?.typed ?? 0);
          io.signal("wrong", Math.min(255, local?.wrong ?? 0));
        }
        if (local && local.wrong > misses) { misses = local.wrong; flash = 0.25; }
        flash = Math.max(0, flash - dt);

        const typed = hold ? 0 : Math.min(text.length, Math.max(local?.typed ?? 0, shared.right ?? 0));
        const shown = hold ? 0 : revealed(io.spec, card, at);
        // Only the one who types is kept from the card.
        const secret = typing && !flashing;
        const stateOf = (i) => (i < typed ? "done" : !secret ? "open" : i < shown ? "hint" : "todo");
        const key = `${index}:${typed}:${shown}:${secret}:${flash > 0}`;
        if (key !== drawn) {
          drawn = key;
          board.dataset.wrong = flash > 0 ? "1" : "0";
          board.replaceChildren(...[...text].map((char, i) => {
            const state = stateOf(i);
            const span = el("span", "read-it-out-ch", state === "todo" || char === " " ? " " : char);
            span.dataset.state = char === " " && i !== typed ? "gap" : state;
            if (secret && i === typed) span.dataset.next = "1";
            return span;
          }));
        }
        note.set(`Card ${index + 1} of ${cards.length} · ${typist?.name ?? "?"} types${reader ? ` · ${reader.name} reads` : ""}`);

        lane(surface, layer, { label: "TIME", colour: secret ? GOLD : INK });
        if (solo) stretch(surface, layer, { from: 0, to: FLASH / io.spec.slot, colour: GOLD, alpha: 0.35 });
        stretch(surface, layer, { from: io.spec.reveal / io.spec.slot, to: 1, colour: WARM, alpha: 0.35 });
        cursor(surface, layer, { at: at / io.spec.slot, colour: secret ? GOLD : INK });
        const seen = [...text].map((char, i) => (char === " " ? " " : stateOf(i) === "todo" ? "•" : char)).join("").toUpperCase();
        const complete = !hold && typed >= text.length;
        sign(surface, layer, { text: seen, colour: complete || !secret ? GOLD : INK });

        const poses = {};
        if (!hold && typist) poses[typist.seat] = { armL: 1.1 + Math.sin(time * 18) * 0.35, armR: 1.1 - Math.sin(time * 18) * 0.35 };
        if (!hold && reader) poses[reader.seat] = { mouth: 0.5 + Math.sin(time * 11) * 0.5, armR: 1.6 };
        if (hold) return { say: !mine ? "One reads a card aloud, the other types it" : solo ? "A card flashes: remember it, then type it" : typing ? `Listen to ${reader?.name ?? "the reader"}, then type what you hear` : "You read the card aloud first" };
        if (complete) return { say: "Got it!", poses };
        if (!mine) return { say: solo ? "They type the card from memory" : "One reads the card aloud, the other types it", poses };
        if (flashing) return { say: "Remember this card", now: true, poses };
        if (typing) return { say: solo ? "Type the card from memory" : shown > 0 ? "Type it: late letters count half" : `Type what ${reader?.name ?? "the reader"} reads out`, now: true, poses };
        return { say: `Read it aloud to ${typist?.name ?? "the typist"}, and spell it if you must`, now: true, poses };
      },
      unmount() { board.remove(); note.node.remove(); },
    };
  },
};
