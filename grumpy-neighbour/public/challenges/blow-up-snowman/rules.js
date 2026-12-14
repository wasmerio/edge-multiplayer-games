// Blow-Up Snowman: every HO from anyone pumps one shared snowman; hush when he creaks, or he bursts.
const ON = 128;
const OFF = 96;
// Rises this close together, from any device, are one pump.
const MERGE = 8;
const TIE = 60;
const PAUSE = 20;
const LEAD = 15;
const GAP = 13;
const SLACK = 10;
// By level: snowmen, the pump where the creak starts, how many pumps it lasts. Level 0 is the practice.
const TABLE = [
  { rounds: 1, start: [3, 4], zone: [5, 5], total: 240 },
  { rounds: 2, start: [5, 6], zone: [4, 4], total: 450 },
  { rounds: 2, start: [5, 8], zone: [2, 5], total: 450 },
  { rounds: 2, start: [5, 8], zone: [2, 2], total: 450 },
];

function close(state, phase, result) {
  state.phase = phase;
  state.rest = PAUSE;
  state.results.push(result);
  state.members.forEach((_, j) => (result >= 0.9 ? state.good : state.bad).push(j));
}

const total = (state, spec) => {
  const open = state.phase === 0 ? 0.5 * Math.min(1, state.size / spec.rounds[state.round].start) : 0;
  return (state.results.reduce((sum, value) => sum + value, 0) + open) / spec.rounds.length;
};

export default {
  id: "blow-up-snowman",
  category: "voice",
  verb: "Pump, then hush",
  cast: "all",
  sensors: ["level"],
  length: "short",
  timeout: "score",
  signals: ["loud"],
  player: ["level"],
  shared: ["round", "size", "phase", "quiet", "creak", "pct"],

  setup(rng, { level }) {
    const row = TABLE[level];
    const rounds = [];
    let from = 0;
    for (let r = 0; r < row.rounds; r++) {
      const start = rng.int(row.start[0], row.start[1]);
      rounds.push({ from, start, limit: start + rng.int(row.zone[0], row.zone[1]), scarf: rng.int(0, 7) });
      from += LEAD + (start - 1) * GAP + TIE + PAUSE + SLACK;
    }
    return { level, tie: TIE, total: row.total, rounds };
  },

  start(spec, cast) {
    return {
      spec, round: 0, size: 0, phase: 0, quiet: 0, rest: 0, last: -99, results: [],
      members: Array.from({ length: cast }, () => ({ level: 0, high: false })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  // phase: 0 pumping, 1 tied off, 2 burst.
  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (state.finished) return;
    let rise = -1;
    let loud = false;
    state.members.forEach((member, j) => {
      member.level = Math.max(input[j]?.loud || 0, input[j]?.act ? 255 : 0);
      const high = member.level >= (member.high ? OFF : ON);
      if (high && !member.high && rise < 0) rise = j;
      member.high = high;
      loud = loud || high;
    });
    const now = spec.rounds[state.round];
    if (state.phase !== 0) {
      state.rest -= 1;
      if (state.rest <= 0 && state.round + 1 >= spec.rounds.length) state.finished = true;
      else if (state.rest <= 0) Object.assign(state, { round: state.round + 1, size: 0, phase: 0, quiet: 0 });
    } else {
      if (rise >= 0 && tick - state.last > MERGE) {
        state.size += 1;
        state.last = tick;
        state.good.push(rise);
        state.beat = state.size >= now.start;
      }
      state.quiet = loud || state.size === 0 ? 0 : state.quiet + 1;
      if (state.size >= now.limit) close(state, 2, 0);
      else if (state.quiet >= TIE) close(state, 1, Math.min(1, state.size / now.start));
    }
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.size = state.size;
    out.shared.phase = state.phase;
    out.shared.quiet = state.quiet;
    out.shared.creak = state.phase === 0 && state.size >= state.spec.rounds[state.round].start ? 1 : 0;
    out.shared.pct = Math.round(total(state, state.spec) * 100);
    state.members.forEach((member, j) => { out.player[j].level = member.level; });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: total,

  done: (state) => state.finished,

  // Pumps each snowman up to his first creak, then keeps quiet.
  perfect(spec, tick) {
    const on = spec.rounds.some((round) => {
      const k = (tick - round.from - LEAD) / GAP;
      return k >= 0 && k < round.start && Number.isInteger(k);
    });
    return { act: on ? 1 : 0, loud: on ? 230 : 0 };
  },
};
