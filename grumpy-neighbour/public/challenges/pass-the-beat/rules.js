// Pass the Beat: the clock ticks a tempo and stops; the cast keeps it going, one tap each in turn round the seats.
export const CLOCK = -1;
const TAIL = 12;
// A tap this close to the beat scores in full; out to the margin it falls to six tenths.
const SWEET = 4;
// By level; level 0 is the trial: two ticks heard, one slow lap.
const LEAD = [2, 4, 4, 4];
const INTERVAL = [[20, 20], [17, 20], [14, 16], [12, 13]];
const BEATS = [[4, 4], [16, 18], [20, 22], [24, 26]];
const MARGIN = [9, 8, 7, 7];

const clamp = (value) => Math.max(0, Math.min(1, value));

function advance(state, spec, tick, due) {
  state.beat += 1;
  state.due = due;
  if (state.beat >= spec.total) state.end = tick;
}

export default {
  id: "pass-the-beat",
  category: "fingers",
  verb: "Pass the beat on",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["hits", "slips"],
  shared: ["beat", "due", "tick", "missed"],

  setup(rng, { level, cast }) {
    const interval = rng.int(...INTERVAL[level]);
    const first = rng.int(8, 14);
    const seats = Array.from({ length: cast }, (_, j) => j);
    // A small cast keeps the clock in the round, so there is always someone to pass to.
    const ring = cast < 3 ? [CLOCK, ...seats] : seats;
    const total = level === 0 ? Math.max(4, ring.length) : Math.max(rng.int(...BEATS[level]), ring.length * 2);
    // From this beat on the round runs the other way; 0 is no bell.
    const bell = level === 3 && ring.length >= 3 ? rng.int(ring.length + 1, total - ring.length) : 0;
    let at = rng.int(0, cast - 1) + (cast < 3 ? 1 : 0);
    let way = 1;
    const order = [];
    for (let k = 0; k < total; k++) {
      order.push(ring[at]);
      if (k + 1 === bell) way = -way;
      at = (at + way + ring.length) % ring.length;
    }
    return {
      level, interval, first, order, bell, total, margin: MARGIN[level],
      start: first + LEAD[level] * interval,
      // How many beats show whose turn it is before the lamps go dark.
      lit: level >= 2 ? ring.length : total,
      turns: order.filter((seat) => seat !== CLOCK).length,
    };
  },

  start(spec, cast) {
    return {
      beat: 0, due: spec.start, tick: 0, end: -1, credit: 0, slips: 0, missed: 0,
      members: Array.from({ length: cast }, () => ({ hits: 0, slips: 0 })),
      good: [], bad: [], pulse: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.pulse = tick >= spec.first && tick < spec.start && (tick - spec.first) % spec.interval === 0;
    if (tick < spec.first || state.beat >= spec.total) return;
    const seat = spec.order[state.beat];
    const gap = tick - state.due;
    let counted = false;
    state.members.forEach((member, j) => {
      if (!input[j]?.tap) return;
      if (j === seat && !counted && Math.abs(gap) <= spec.margin) {
        counted = true;
        state.credit += Math.abs(gap) <= SWEET ? 1 : 1 - (0.4 * (Math.abs(gap) - SWEET)) / (spec.margin - SWEET);
        member.hits += 1;
        state.good.push(j);
        return;
      }
      state.slips += 1;
      member.slips += 1;
      state.bad.push(j);
    });
    if (counted) { advance(state, spec, tick, tick + spec.interval); return; }
    if (seat === CLOCK && gap >= 0) { state.pulse = true; advance(state, spec, tick, tick + spec.interval); return; }
    if (gap > spec.margin) {
      state.missed += 1;
      state.bad.push(seat);
      advance(state, spec, tick, state.due + spec.interval);
    }
  },

  publish(state, out) {
    out.shared.beat = state.beat;
    out.shared.due = state.due;
    out.shared.tick = state.tick;
    out.shared.missed = state.missed;
    state.members.forEach((member, j) => {
      out.player[j].hits = Math.min(255, member.hits);
      out.player[j].slips = Math.min(255, member.slips);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.pulse) out.beat();
  },

  score: (state, spec) => clamp((state.credit - state.slips * 0.5) / Math.max(1, spec.turns)),

  done: (state) => state.end >= 0 && state.tick >= state.end + TAIL,

  perfect(spec, tick, j) {
    const k = (tick - spec.start) / spec.interval;
    return { act: Number.isInteger(k) && k >= 0 && spec.order[k] === j ? 1 : 0 };
  },
};
