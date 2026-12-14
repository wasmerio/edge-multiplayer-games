// Read It Out: one caroller reads a card aloud and the other types what they hear. Alone, the card flashes and is typed from memory.
const EASY = ["snow", "bell", "star", "gift", "tree", "sled", "holly", "carol", "elves", "cocoa"];
const FIRST = ["red", "big", "old", "cold", "warm", "tiny", "jolly", "shiny", "merry", "frosty"];
const SECOND = ["sled", "bell", "star", "hat", "scarf", "candle", "mitten", "ribbon", "robin", "parcel"];
const ODD = ["wreath", "icicle", "sleigh", "myrrh", "gnome", "choir", "yuletide", "chimney", "biscuit", "marzipan", "bauble", "cinnamon", "eggnog", "knitwear"];
const HEAD = ["zib", "flo", "tok", "mip", "nub", "wig", "pez", "quo", "jin", "bru"];
const MID = ["ba", "li", "to", "nu", "ke", "zo", "fi", "ra"];
const TAIL = ["dle", "kin", "pop", "zle", "nix", "bok", "wyn", "tuf"];
// By level; level 0 is the trial: one short word, a long slot and a late reveal.
const MAKE = [
  (rng) => rng.pick(EASY),
  (rng) => `${rng.pick(FIRST)} ${rng.pick(SECOND)}`,
  (rng) => rng.pick(ODD),
  (rng) => rng.pick(HEAD) + rng.pick(MID) + rng.pick(TAIL),
];
const CARDS = [1, 3, 4, 3];
const SLOT = [240, 290, 220, 290];
const REVEAL = [150, 165, 135, 175];
// How long a lone player sees the card, and how long the reader has before the flawless typist starts.
export const FLASH = 60;
const KEY = 4;
const PAUSE = 20;
const LATE = 6;

// How many letters of a card the blanks have given away, `at` ticks into its slot.
export const revealed = (spec, card, at) => (at < spec.reveal ? 0 : Math.min(card.text.length, 1 + Math.floor((at - spec.reveal) / card.step)));

export default {
  id: "read-it-out",
  category: "fingers",
  verb: "Read and type",
  cast: 2,
  sensors: ["text"],
  length: "medium",
  timeout: "score",
  signals: ["card", "right", "wrong"],
  player: [],
  shared: ["card", "at", "typist", "right", "points"],

  setup(rng, { level }) {
    const cards = [];
    while (cards.length < CARDS[level]) {
      const text = MAKE[level](rng);
      if (cards.some((card) => card.text === text)) continue;
      cards.push({ text, step: Math.max(3, Math.floor((SLOT[level] - REVEAL[level] - 10) / text.length)) });
    }
    return { level, slot: SLOT[level], reveal: REVEAL[level], cards, total: cards.reduce((sum, card) => sum + card.text.length, 0) };
  },

  start(spec, cast) {
    return { cast: Math.max(1, cast), card: 0, begin: 0, at: 0, right: 0, wrong: 0, past: 0, credit: 0, doneAt: -1, good: [], bad: [], beat: false, finished: false };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (state.finished) return;
    const card = spec.cards[state.card];
    const at = tick - state.begin;
    state.at = at;
    if (state.doneAt >= 0 ? tick >= state.doneAt + PAUSE : at >= spec.slot) {
      if (state.card >= spec.cards.length - 1) { state.finished = true; return; }
      state.past += state.wrong;
      Object.assign(state, { card: state.card + 1, begin: tick, at: 0, right: 0, wrong: 0, doneAt: -1, beat: true });
      return;
    }
    if (state.doneAt >= 0) return;
    // Keyboard holders swap each card.
    const j = state.card % state.cast;
    const sent = input[j];
    if (!sent || sent.card !== state.card + 1 || (state.cast === 1 && at < FLASH)) return;
    if (sent.wrong > state.wrong) { state.wrong = sent.wrong; state.bad.push(j); }
    const right = Math.max(state.right, Math.min(card.text.length, sent.right, state.right + 2));
    const shown = revealed(spec, card, at - LATE);
    // A letter typed after its blank gave it away counts half.
    for (let i = state.right; i < right; i++) state.credit += i < shown ? 1 : 2;
    state.right = right;
    if (right >= card.text.length) { state.doneAt = tick; state.good.push(j); }
  },

  publish(state, out) {
    out.shared.card = state.card;
    out.shared.at = Math.min(65535, state.at);
    out.shared.typist = state.card % state.cast;
    out.shared.right = state.right;
    out.shared.points = state.credit;
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => Math.max(0, Math.min(1, (state.credit / 2 - (state.past + state.wrong) / 4) / spec.total)),

  done: (state) => state.finished,

  // Every member sends the typist's numbers: the rules read only the one whose card it is.
  perfect(spec, tick) {
    let begin = 0;
    for (let c = 0; c < spec.cards.length; c++) {
      const length = spec.cards[c].text.length;
      const end = begin + FLASH + KEY * length + PAUSE;
      if (tick < end || c === spec.cards.length - 1) return { act: 0, card: c + 1, right: Math.max(0, Math.min(length, Math.floor((tick - begin - FLASH) / KEY))), wrong: 0 };
      begin = end;
    }
    return { act: 0 };
  },
};
