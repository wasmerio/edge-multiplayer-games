// Odd Caroller: every caroller holds a snowman, one differs in a detail, and only its holder presses.
const GRACE = 10;
const REVEAL = 45;
const PRESS_AT = 45;
// By level; level 0 is the practice: one round, a big top hat on a plain snowman.
const ROUNDS = [1, 4, 5, 6];
const SPAN = [240, 210, 170, 140];
// Rounds in which no caroller holds the odd one, for a cast under three and from three up.
const NOBODY = [[0, 1, 2, 2], [0, 0, 0, 1]];
// What may differ: a detail and its two values. Never a colour alone.
const HAT = ["hat", 0, 1];
const ARMS = ["arms", 0, 1];
const SCARF = ["scarf", 0, 1];
const BUTTONS = ["buttons", 3, 2];
const STRIPES = ["scarf", 1, 2];
const NOSE = ["nose", 0, 1];
const BAND = ["hat", 1, 2];
const DETAILS = [[HAT], [HAT, ARMS, SCARF], [BUTTONS, STRIPES, NOSE, ARMS], [BUTTONS, STRIPES, BAND, NOSE]];

const holds = (round, cast) => round.odd >= 0 && round.odd < cast;

export default {
  id: "odd-caroller",
  category: "brain",
  verb: "Own the odd snowman",
  cast: 3,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["pressed", "wrong"],
  shared: ["round", "at", "phase", "won"],

  setup(rng, { level, cast }) {
    const count = ROUNDS[level];
    const empty = NOBODY[cast >= 3 ? 1 : 0][level];
    const kinds = rng.shuffle(Array.from({ length: count }, (_, i) => i < empty));
    const rounds = kinds.map((nobody) => {
      const base = level === 0
        ? { hat: 0, buttons: 3, scarf: 1, arms: 0, nose: 0 }
        : { hat: rng.int(0, 1), buttons: rng.int(2, 3), scarf: rng.int(0, 2), arms: rng.int(0, 1), nose: rng.int(0, 1) };
      const [key, a, b] = rng.pick(DETAILS[level]);
      const swap = level > 0 && rng.next() < 0.5;
      base[key] = swap ? b : a;
      // Under three carollers the neighbour's own snowmen fill the row, and one of those may be the odd one.
      const odd = !nobody ? rng.int(0, cast - 1) : cast < 3 ? rng.int(cast, 2) : -1;
      return { base, key, value: swap ? a : b, odd };
    });
    return { level, cast, span: SPAN[level], reveal: REVEAL, rounds, total: count * SPAN[level] };
  },

  start(spec, cast) {
    return {
      round: 0, at: 0, phase: 0, won: 0, points: 0, endAt: -1,
      pressed: new Array(cast).fill(false), wrong: new Array(cast).fill(0),
      good: [], bad: [], finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const index = Math.min(spec.rounds.length - 1, Math.floor(tick / spec.span));
    const at = tick - index * spec.span;
    if (index !== state.round) { state.round = index; state.pressed.fill(false); }
    const round = spec.rounds[index];
    const cast = state.pressed.length;
    const close = spec.span - REVEAL;
    state.at = at;
    state.phase = at >= close || state.endAt >= 0 ? 1 : 0;
    if (at >= GRACE && at < close && state.endAt < 0) {
      state.pressed.forEach((pressed, j) => {
        if (pressed || !input[j]?.tap) return;
        state.pressed[j] = true;
        if (round.odd === j) {
          state.points += 1;
          state.won |= 1 << index;
          state.good.push(j);
          if (spec.level === 0) state.endAt = tick + 30;
        } else {
          state.points -= 0.5;
          state.wrong[j] += 1;
          state.bad.push(j);
        }
      });
    }
    if (at === close && !holds(round, cast) && !state.pressed.some(Boolean)) {
      state.points += 1;
      state.won |= 1 << index;
      state.pressed.forEach((_, j) => state.good.push(j));
    }
    if (tick + 1 >= spec.total || (state.endAt >= 0 && tick >= state.endAt)) state.finished = true;
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.at = state.at;
    out.shared.phase = state.phase;
    out.shared.won = state.won;
    state.pressed.forEach((pressed, j) => {
      out.player[j].pressed = pressed ? 1 : 0;
      out.player[j].wrong = Math.min(255, state.wrong[j]);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score: (state, spec) => Math.max(0, Math.min(1, state.points / spec.rounds.length)),

  done: (state) => state.finished,

  perfect(spec, tick, j) {
    const index = Math.floor(tick / spec.span);
    const round = spec.rounds[index];
    return { act: round && round.odd === j && tick - index * spec.span === PRESS_AT ? 1 : 0 };
  },
};
