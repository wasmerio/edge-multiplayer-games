// Count to Ten: the sign shows a number, cover the camera (or hold the button), count that many seconds, uncover.
const SHOW = 60;
const TAIL = 10;
const MIN_RUN = 30;
const GAP = 4;
const COVERED = 128;
// Seconds to count by level, one range per round; level 0 is the practice.
const ROUNDS = [[[3, 3]], [[3, 4], [5, 7]], [[4, 5], [8, 10]], [[7, 8], [11, 13]]];

const windowOf = (seconds) => 20 + Math.round(seconds * 42);
const scoreOf = (length, ticks) => {
  const tolerance = ticks * 0.1;
  return Math.max(0, Math.min(1, 1 - (Math.abs(length - ticks) - tolerance) / (ticks / 3 - tolerance)));
};

// Which round a tick falls in and how far into it.
export function locate(spec, tick) {
  const index = spec.rounds.findIndex((round) => tick < round.from + round.span);
  if (index < 0) return { index: spec.rounds.length, into: 0, round: null };
  return { index, into: tick - spec.rounds[index].from, round: spec.rounds[index] };
}

export default {
  id: "count-to-ten",
  category: "body",
  verb: "Count in the dark",
  cast: "all",
  sensors: ["motion"],
  length: "long",
  timeout: "score",
  signals: ["cover"],
  player: ["covered", "got", "last", "pct"],
  shared: ["round", "into", "seconds"],

  setup(rng, { level }) {
    let from = 0;
    const rounds = ROUNDS[level].map(([lo, hi]) => {
      const seconds = rng.int(lo, hi);
      const round = { from, seconds, ticks: seconds * 30, span: SHOW + windowOf(seconds) + TAIL };
      from += round.span;
      return round;
    });
    return { level, rounds, total: from, tick: level === 0 };
  },

  start(spec, cast) {
    return {
      count: spec.rounds.length,
      members: Array.from({ length: cast }, () => ({ round: -1, begin: -1, last: -1, gap: 0, ended: false, got: 0, last_: 0, scores: [] })),
      at: locate(spec, 0), good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const at = locate(spec, tick);
    state.at = at;
    if (!at.round) { state.finished = true; return; }
    const { round, into } = at;
    const open = into >= SHOW;
    if (spec.tick && open && (into - SHOW) % 30 === 0 && into - SHOW < 30 * (round.seconds + 1)) state.beat = true;
    state.members.forEach((member, j) => {
      if (member.round !== at.index) Object.assign(member, { round: at.index, begin: -1, last: -1, gap: 0, ended: false, got: 0 });
      const settle = (length) => {
        member.ended = true;
        member.got = Math.max(1, Math.min(255, Math.round(length / 3)));
        const value = scoreOf(length, round.ticks);
        member.scores[at.index] = value;
        member.last_ = Math.round(value * 100);
        (value >= 0.5 ? state.good : state.bad).push(j);
      };
      const covered = Boolean(input[j]?.act) || (input[j]?.cover ?? 0) >= COVERED;
      if (!open || member.ended) return;
      if (covered) {
        if (member.begin < 0) member.begin = tick;
        member.last = tick;
        member.gap = 0;
      } else if (member.begin >= 0 && ++member.gap >= GAP) {
        if (member.last - member.begin + 1 >= MIN_RUN) settle(member.last - member.begin + 1);
        else { member.begin = -1; member.gap = 0; }
      }
      if (into === round.span - TAIL - 1 && !member.ended) {
        if (member.begin >= 0 && member.last - member.begin + 1 >= MIN_RUN) settle(member.last - member.begin + 1);
        else settle(0);
      }
    });
  },

  publish(state, out) {
    out.shared.round = Math.min(state.at.index, 255);
    out.shared.into = state.at.into;
    out.shared.seconds = state.at.round?.seconds ?? 0;
    const total = state.count;
    state.members.forEach((member, j) => {
      out.player[j].covered = member.begin >= 0 && !member.ended ? 1 : 0;
      out.player[j].got = member.got;
      out.player[j].last = member.last_;
      out.player[j].pct = Math.round(member.scores.reduce((sum, value) => sum + (value ?? 0), 0) / total * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => member.scores.reduce((sum, value) => sum + (value ?? 0), 0) / spec.rounds.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = locate(spec, tick);
    if (!at.round) return { act: 0 };
    const from = SHOW;
    return { act: at.into >= from && at.into < from + at.round.ticks ? 1 : 0 };
  },
};
