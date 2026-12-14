// Gate Code: guess the gate's code of baubles; lamps under every guess say right place, wrong place or not in it.
// By level; level 0 is the practice: two baubles from three, with one lit guess already on the board.
const SIZE = [2, 3, 4, 4];
const KINDS = [3, 4, 5, 6];
const PAR = [3, 4, 5, 5];
const MAX = [4, 8, 8, 8];
const TRIAL_TICKS = 240;
const LINGER = 25;
const FIRST = 45;
const SWITCH = 75;
const SECOND = 120;
export const ENTRY = ["a", "b", "c", "d"];
export const GUESSES = ["g0", "g1", "g2", "g3", "g4", "g5", "g6", "g7"];

export const pack = (guess) => guess.reduce((sum, kind, i) => sum + kind * 7 ** i, 0);
export const unpack = (value, size) => Array.from({ length: size }, (_, i) => Math.floor(value / 7 ** i) % 7);
// Per place: 2 right place, 1 elsewhere in the code, 0 not in it.
export const lampsOf = (guess, code) => guess.map((kind, i) => (kind === code[i] ? 2 : code.includes(kind) ? 1 : 0));
const share = (guess, code) => lampsOf(guess, code).reduce((sum, lamp) => sum + lamp, 0) / (2 * code.length);
const same = (one, two) => one.every((kind, i) => kind === two[i]);

export default {
  id: "gate-code",
  category: "brain",
  verb: "Crack the gate code",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ENTRY,
  player: ENTRY,
  shared: GUESSES,

  setup(rng, { level }) {
    const size = SIZE[level];
    const kinds = KINDS[level];
    const order = rng.shuffle(Array.from({ length: kinds }, (_, i) => i + 1));
    const code = order.slice(0, size);
    const absent = order[size];
    // A guess that teaches: two of the code's baubles swapped (rings), one that is not in it (dark).
    const decoy = [code[1], code[0], ...code.slice(2, size - 1), ...(size > 2 ? [absent] : [])];
    const given = level > 0 ? [] : [rng.pick([[code[1], absent], [code[0], absent]])];
    return { level, size, kinds, par: PAR[level], max: MAX[level], limit: level > 0 ? 0 : TRIAL_TICKS, code, decoy, given };
  },

  start(spec, cast) {
    return {
      spec,
      tries: spec.given.map((guess) => guess.slice()),
      members: Array.from({ length: cast }, () => ({ entry: ENTRY.map(() => 0) })),
      best: 0, solved: false, end: -1, finished: false, good: [], bad: [], beat: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (state.end < 0 && spec.limit && tick >= spec.limit) state.end = tick;
    if (state.end >= 0) { state.finished = tick >= state.end; return; }
    state.members.forEach((member, j) => {
      member.entry = ENTRY.map((name, i) => { const kind = input[j]?.[name] || 0; return i < spec.size && kind <= spec.kinds ? kind : 0; });
      if (!input[j]?.tap || state.end >= 0) return;
      const guess = member.entry.slice(0, spec.size);
      if (guess.every((kind) => kind === 0)) return;
      const fresh = !state.tries.some((tried) => same(tried, guess));
      if (guess.includes(0) || new Set(guess).size < spec.size || !fresh) { state.bad.push(j); return; }
      state.tries.push(guess);
      state.best = Math.max(state.best, share(guess, spec.code));
      state.solved = same(guess, spec.code);
      if (state.solved) state.good.push(j); else state.beat = true;
      if (state.solved || state.tries.length >= spec.max) state.end = tick + LINGER;
    });
  },

  publish(state, out) {
    state.tries.forEach((guess, i) => { out.shared[GUESSES[i]] = pack(guess); });
    state.members.forEach((member, j) => { ENTRY.forEach((name, i) => { out.player[j][name] = member.entry[i]; }); });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    if (!state.solved) return 0.45 * state.best;
    return Math.max(0.5, 1 - 0.12 * Math.max(0, state.tries.length - spec.par));
  },

  done: (state) => state.finished,

  // One teaching guess, then the code; the practice already has its lit guess, so the code goes in at once.
  perfect(spec, tick, j) {
    if (j > 0) return { act: 0 };
    const first = spec.level > 0 && tick < SWITCH;
    const guess = first ? spec.decoy : spec.code;
    const press = spec.level > 0 && !first ? SECOND : FIRST;
    return { act: tick === press ? 1 : 0, ...Object.fromEntries(guess.map((kind, i) => [ENTRY[i], kind])) };
  },
};
