// Jingle Count: the count goes round the cast; tap a plain number, hold a bell number, leave a seven alone.
export const PAGE = 6;
const TAIL = 8;
const TAP_UNDER = 8;
const HOLD_FROM = 12;
// By level; level 0 is the trial: count to six, one second a turn.
const SLOT = [30, 30, 27, 24];
const COUNT = [6, 16, 22, 28];
const NONE = 0, TAP = 1, HOLD = 2, BAD = 3, PENDING = 4;

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const turnAt = (spec, tick) => Math.floor(tick / spec.slot);

// What a number asks for: 0 no press, 1 a tap, 2 a hold.
export function want(spec, turn) {
  const number = spec.first + turn;
  if (spec.sevens && String(number).includes("7")) return NONE;
  return number % spec.bell === 0 ? HOLD : TAP;
}

export default {
  id: "jingle-count",
  category: "brain",
  verb: "Tap or hold",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["ok", "slips", "down"],
  shared: ["tick", "marks"],

  setup(rng, { level, cast }) {
    const bell = rng.pick([3, 4, 5].filter((each) => gcd(each, cast) === 1));
    const first = level === 0 ? 1 : rng.int(1, 9);
    const count = level === 0 ? Math.max(COUNT[0], Math.min(8, cast)) : COUNT[level] + rng.int(0, 3);
    return { level, cast, bell, first, count, slot: SLOT[level], gold: level === 0, hide: level >= 2 ? 3 : 0, sevens: level === 3 };
  },

  start(spec, cast) {
    return {
      spec, tick: 0,
      kind: Array.from({ length: spec.count }, () => NONE),
      result: Array.from({ length: spec.count }, () => 0),
      members: Array.from({ length: cast }, () => ({ ok: 0, slips: 0, down: 0, press: null })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    const size = state.members.length;
    const turn = turnAt(spec, tick);
    const opens = tick % spec.slot === 0;
    state.beat = opens && turn < spec.count;
    // A turn's result is 1 right or 2 wrong; a wrong one stays wrong.
    const settle = (at, right) => {
      const owner = at % size;
      if (state.result[at] === 2 || (state.result[at] === 1 && right)) return;
      if (state.result[at] === 1) state.members[owner].ok -= 1;
      state.result[at] = right ? 1 : 2;
      if (right) state.members[owner].ok += 1;
      (right ? state.good : state.bad).push(owner);
    };
    if (opens && turn >= 1 && turn <= spec.count && state.kind[turn - 1] === NONE) settle(turn - 1, want(spec, turn - 1) === NONE);
    state.members.forEach((member, j) => {
      const got = input[j] ?? {};
      const down = Boolean(got.act || got.tap);
      member.down = down ? 1 : 0;
      if (got.tap && turn < spec.count) {
        if (turn % size !== j) { member.slips += 1; state.bad.push(j); }
        else if (state.kind[turn] !== NONE) { state.kind[turn] = BAD; member.press = null; settle(turn, false); }
        else { state.kind[turn] = PENDING; member.press = { turn, held: 0 }; }
      }
      const press = member.press;
      if (!press) return;
      if (down) press.held += 1;
      const kind = down ? (press.held >= HOLD_FROM ? HOLD : PENDING) : press.held < TAP_UNDER ? TAP : BAD;
      if (kind === PENDING) return;
      state.kind[press.turn] = kind;
      member.press = null;
      settle(press.turn, kind === want(spec, press.turn));
    });
    state.finished = tick >= spec.count * spec.slot + TAIL;
  },

  publish(state, out) {
    const spec = state.spec;
    const page = Math.floor(Math.min(turnAt(spec, state.tick), spec.count - 1) / PAGE) * PAGE;
    out.shared.tick = state.tick;
    // The results of the six turns on the lane, two bits each.
    out.shared.marks = state.result.slice(page, page + PAGE).reduce((bits, result, i) => bits | (result << (2 * i)), 0);
    state.members.forEach((member, j) => {
      out.player[j].ok = member.ok;
      out.player[j].slips = Math.min(255, member.slips);
      out.player[j].down = member.down;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const right = state.members.reduce((sum, member) => sum + member.ok - member.slips * 0.5, 0);
    return Math.max(0, Math.min(1, right / spec.count));
  },

  done: (state) => state.finished,

  perfect(spec, tick, j) {
    const turn = turnAt(spec, tick);
    const at = tick % spec.slot;
    if (turn >= spec.count || turn % spec.cast !== j) return { act: 0 };
    const asked = want(spec, turn);
    return { act: asked === TAP ? (at === 8 ? 1 : 0) : asked === HOLD && at >= 4 && at <= 18 ? 1 : 0 };
  },
};
