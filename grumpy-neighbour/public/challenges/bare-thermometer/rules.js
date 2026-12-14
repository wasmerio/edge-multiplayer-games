// Bare Thermometer: the sign names a temperature, the cast taps where it sits on a scale numbered only at its ends.
const TAIL = 20;
const THINK = 24;
// By level; level 0 is the practice: one scale from 0 to 10 with every number marked.
const ROUNDS = [1, 3, 4, 4];
const SPAN = [240, 130, 105, 110];
const NEAR = 0.05;
const FAR = 0.2;
const ODD_SPANS = [27, 33, 45, 52, 61];

export const fracOf = (scale, value) => (value - scale.lo) / (scale.hi - scale.lo);
export const posOf = (frac) => 1 + Math.round(Math.max(0, Math.min(1, frac)) * 254);
export const fracAt = (pos) => (pos - 1) / 254;
// 1 within 5 percent of the scale, falling to 0 at 20.
export const marksFor = (miss) => Math.max(0, Math.min(1, (FAR - miss) / (FAR - NEAR)));

function scaleFor(rng, level) {
  if (level === 0) return { lo: 0, hi: 10 };
  if (level === 1) return { lo: 0, hi: 100 };
  if (level === 2) return { lo: -20, hi: 40 };
  const drawn = rng.int(-24, 44);
  const lo = drawn % 5 === 0 ? drawn + 2 : drawn;
  return { lo, hi: lo + rng.pick(ODD_SPANS) };
}

// Where a challenge tick falls: which round, and how far into it.
function locate(spec, tick) {
  const round = Math.max(0, Math.min(spec.rounds.length - 1, Math.floor(tick / spec.span)));
  return { round, at: Math.max(0, tick - round * spec.span) };
}

export default {
  id: "bare-thermometer",
  category: "brain",
  verb: "Tap the temperature",
  cast: 1,
  sensors: [],
  length: "short",
  timeout: "score",
  signals: ["pos", "taps"],
  player: ["pos", "got", "sum"],
  shared: ["round", "at"],

  setup(rng, { level }) {
    const rounds = [];
    for (let r = 0; r < ROUNDS[level]; r++) {
      const scale = scaleFor(rng, level);
      const edge = Math.max(1, Math.round((scale.hi - scale.lo) * 0.06));
      const before = rounds[r - 1];
      let target = 5;
      for (let tries = 0; level > 0 && tries < 8; tries++) {
        target = rng.int(scale.lo + edge, scale.hi - edge);
        if (!before || Math.abs(fracOf(scale, target) - fracOf(before, before.target)) >= 0.15) break;
      }
      rounds.push({ ...scale, target });
    }
    return { level, marked: level === 0, span: SPAN[level], tail: TAIL, think: THINK, rounds, total: SPAN[level] * ROUNDS[level] };
  },

  start(spec, cast) {
    return {
      round: 0, at: 0, rest: 0, rounds: spec.rounds.length, finished: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ seen: 0, pos: 0, got: 0, sum: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const { round, at } = locate(spec, tick);
    if (round !== state.round) {
      state.round = round;
      for (const member of state.members) { member.pos = 0; member.got = 0; }
    }
    state.at = Math.min(at, spec.span);
    const closes = spec.span - spec.tail;
    const scale = spec.rounds[round];
    state.members.forEach((member, j) => {
      const taps = input[j]?.taps ?? 0;
      const pos = input[j]?.pos ?? 0;
      const tapped = taps !== member.seen;
      member.seen = taps;
      // Only the first tap of a round counts.
      if (tapped && pos > 0 && at < closes && member.pos === 0) {
        member.pos = Math.min(255, pos);
        member.got = marksFor(Math.abs(fracAt(member.pos) - fracOf(scale, scale.target)));
        member.sum += member.got;
        (member.got >= 0.5 ? state.good : state.bad).push(j);
      } else if (at === closes && member.pos === 0) state.bad.push(j);
    });
    if (round === spec.rounds.length - 1 && state.members.every((member) => member.pos > 0)) state.rest += 1;
    state.finished = tick + 1 >= spec.total || state.rest >= spec.tail;
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.at = state.at;
    state.members.forEach((member, j) => {
      out.player[j].pos = member.pos;
      out.player[j].got = Math.round(member.got * 100);
      out.player[j].sum = Math.round((member.sum / state.rounds) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, member.sum / state.rounds)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const { round, at } = locate(spec, tick);
    const scale = spec.rounds[round];
    return { act: 0, pos: posOf(fracOf(scale, scale.target)), taps: round + (at >= spec.think ? 1 : 0) };
  },
};
