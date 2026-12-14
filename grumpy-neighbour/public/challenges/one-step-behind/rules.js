// One Step Behind: the neighbour shows a move on every beat, the cast makes the move of the beat before.
const SHIFT = 8;
const NEED = 4;
const TAIL = 6;
// By level; level 0 is the practice: three slow moves, the late copy always shown.
const BEATS = [40, 36, 30, 24];
const MOVES = [3, 8, 11, 15];
const GHOST = [99, 99, 4, 0];
const LEADS = [20, 22, 24, 26, 28];
export const NAMES = ["", "LEFT", "RIGHT", "UP", "DOWN"];

// Which beat a tick falls in (-1 before the first) and how far into it.
export function locate(spec, tick) {
  const at = tick - spec.lead;
  return at < 0 ? { beat: -1, into: 0 } : { beat: Math.floor(at / spec.beat), into: at % spec.beat };
}

const each = (member, spec) => member.right / spec.moves.length;

export default {
  id: "one-step-behind",
  category: "brain",
  verb: "Copy one move late",
  cast: 1,
  sensors: ["motion"],
  length: "short",
  timeout: "score",
  signals: ["zone"],
  player: ["zone", "right", "last", "lo", "hi"],
  shared: ["cursor"],

  setup(rng, { level }) {
    const moves = [rng.pick([1, 2, 3, 4])];
    // No move comes twice in a row, so copying at once is never right.
    while (moves.length < MOVES[level]) moves.push(rng.pick([1, 2, 3, 4].filter((move) => move !== moves[moves.length - 1])));
    const lead = rng.pick(LEADS);
    const beat = BEATS[level];
    return { level, beat, lead, moves, ghost: GHOST[level], total: lead + (moves.length + 1) * beat + SHIFT + TAIL };
  },

  start(spec, cast) {
    return {
      spec, tick: 0,
      members: Array.from({ length: cast }, () => ({ zone: 0, right: 0, last: 0, mask: 0, counts: [0, 0, 0, 0, 0] })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    const shown = locate(spec, tick);
    state.beat = shown.beat >= 0 && shown.beat <= spec.moves.length && shown.into === 0;
    // A beat is judged a few ticks late: nobody moves in no time, and a guest's input travels.
    const judged = locate(spec, tick - SHIFT);
    const want = spec.moves[judged.beat - 1];
    state.members.forEach((member, j) => {
      const zone = input[j]?.zone;
      member.zone = zone >= 1 && zone <= 4 ? zone : 0;
      if (!want) return;
      if (judged.into === 0) member.counts = [0, 0, 0, 0, 0];
      member.counts[member.zone] += 1;
      if (judged.into !== spec.beat - 1) return;
      let best = 1;
      for (let move = 2; move <= 4; move++) if (member.counts[move] > member.counts[best]) best = move;
      const made = member.counts[best] >= NEED ? best : 0;
      member.last = made === want ? 1 : 2;
      if (made !== want) { state.bad.push(j); return; }
      member.right += 1;
      member.mask |= 1 << (judged.beat - 1);
      state.good.push(j);
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    state.members.forEach((member, j) => {
      out.player[j].zone = member.zone;
      out.player[j].right = member.right;
      out.player[j].last = member.last;
      // Which beats were copied right, one bit each, in two halves.
      out.player[j].lo = member.mask & 255;
      out.player[j].hi = (member.mask >> 8) & 255;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + each(member, spec), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const { beat } = locate(spec, tick);
    return { act: 0, zone: spec.moves[beat - 1] ?? 0 };
  },
};
