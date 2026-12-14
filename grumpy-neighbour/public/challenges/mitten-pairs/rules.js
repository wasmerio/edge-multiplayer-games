// Mitten Pairs: mittens hang face down on a line; the cast takes clocked turns to flip two and find every pair.
// By level; level 0 is the practice: two pairs, a long look, two slow turns.
const PAIRS = [2, 3, 4, 6];
const PEEK = [60, 90, 75, 60];
const SPAN = [90, 120, 120, 120];
const TURNS = [2, 6, 8, 12];
const GLYPHS = 6;

// A tap on the wire: a counter in the high four bits, so a second tap on the same mitten is a new value.
export const tapOf = (count, mitten) => (1 + (count % 15)) * 16 + mitten;

// Where a tick falls: turn -1 is the look at the start; `at` counts from the start of the stretch.
export function locate(spec, tick) {
  if (tick < spec.peek) return { turn: -1, at: tick, left: spec.peek - tick };
  const at = (tick - spec.peek) % spec.span;
  return { turn: Math.floor((tick - spec.peek) / spec.span), at, left: spec.span - at };
}

export default {
  id: "mitten-pairs",
  category: "brain",
  verb: "Find the mitten pairs",
  cast: 3,
  sensors: ["tap"],
  length: "long",
  timeout: "score",
  signals: ["pick"],
  player: ["found", "miss"],
  shared: ["turn", "left", "open", "kept", "found", "picks"],

  setup(rng, { level, cast }) {
    const pairs = PAIRS[level];
    const glyphs = rng.shuffle([0, 1, 2, 3, 4, 5]);
    const colours = rng.shuffle([0, 1, 2, 3, 4, 5]);
    // From level 2 the faces look alike: a few shapes in two colours each.
    const alike = level >= 2;
    const faces = Array.from({ length: pairs }, (_, i) => (alike ? glyphs[i >> 1] + GLYPHS * colours[i & 1] : glyphs[i] + GLYPHS * colours[i]));
    const cards = rng.shuffle(faces.flatMap((face) => [face, face]));
    const order = rng.shuffle(faces);
    const answer = order.map((face) => [cards.indexOf(face), cards.lastIndexOf(face)]);
    return { level, cast: Math.max(1, cast), pairs, cards, answer, peek: PEEK[level], span: SPAN[level], turns: TURNS[level] };
  },

  start(spec, cast) {
    return {
      turn: -1, left: spec.peek, found: 0, over: false, picked: [],
      up: spec.cards.map(() => 0),
      members: Array.from({ length: cast }, () => ({ seen: 0, taken: 0, found: 0, miss: 0 })),
      good: [], bad: [], beat: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const { turn, left } = locate(spec, tick);
    if (turn !== state.turn) {
      // A new turn: whatever was flipped and did not match goes face down again.
      state.up = state.up.map((value) => (value === 2 ? 2 : 0));
      state.picked = [];
      state.turn = turn;
      state.beat = turn < spec.turns;
    }
    state.left = left;
    if (turn >= spec.turns) { state.over = true; return; }
    state.members.forEach((member, j) => {
      const value = input[j]?.pick ?? 0;
      // A tap is a value that has stood for two ticks: noise on the wire flips nothing.
      const steady = value === member.seen;
      member.seen = value;
      if (!steady || value === member.taken) return;
      member.taken = value;
      const mitten = value & 15;
      if (value < 16 || turn < 0 || turn % state.members.length !== j) return;
      if (mitten >= spec.cards.length || state.up[mitten] !== 0 || state.picked.length >= 2) return;
      state.up[mitten] = 1;
      state.picked.push(mitten);
      if (state.picked.length < 2) return;
      const [a, b] = state.picked;
      if (spec.cards[a] === spec.cards[b]) {
        state.up[a] = 2;
        state.up[b] = 2;
        state.found += 1;
        member.found += 1;
        state.good.push(j);
      } else {
        member.miss += 1;
        state.bad.push(j);
      }
    });
  },

  publish(state, out) {
    const mask = (wanted) => state.up.reduce((bits, value, i) => bits | (value === wanted ? 1 << i : 0), 0);
    // 0 while the cast looks, then the number of the turn from 1.
    out.shared.turn = state.over ? 255 : state.turn + 1;
    out.shared.left = state.left;
    out.shared.open = mask(1);
    out.shared.kept = mask(2);
    out.shared.found = state.found;
    out.shared.picks = state.picked.length;
    state.members.forEach((member, j) => {
      out.player[j].found = member.found;
      out.player[j].miss = Math.min(255, member.miss);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.found / spec.pairs,

  done: (state, spec) => state.over || state.found >= spec.pairs,

  perfect(spec, tick, j) {
    const { turn, at } = locate(spec, tick);
    if (turn < 0 || turn >= spec.pairs || turn % spec.cast !== j || at < 12) return { act: 0, pick: 0 };
    return { act: 0, pick: at < 32 ? tapOf(0, spec.answer[turn][0]) : tapOf(1, spec.answer[turn][1]) };
  },
};
