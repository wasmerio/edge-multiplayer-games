// Rock the Cradle: every tap rocks the cradle, and each rock must come a little slower than the one before.
const ROCKS = [4, 7, 9, 10];
// The step a flawless player adds to each gap, and the mean step the time allows, in ticks.
const STEP = [6, 5, 4, 4];
const ROOM = [14, 8, 6, 5];
const QUIET = 5;
// Ticks a rock may come before the line; the line still climbs one tick per rock.
const SLACK = 3;
const TAIL = 20;

export default {
  id: "rock-the-cradle",
  category: "fingers",
  verb: "Rock slower and slower",
  cast: 1,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: [],
  player: ["passed", "wakes", "since", "line"],
  shared: ["tick"],

  setup(rng, { level }) {
    const rocks = ROCKS[level];
    const first = level === 0 ? 15 : rng.int(12, 16);
    const taps = [];
    for (let i = 1, at = 0; i <= rocks; i++) taps.push(at += first + STEP[level] * i);
    const steps = (rocks * (rocks + 1)) / 2;
    return { level, rocks, first, taps, limit: rocks * first + ROOM[level] * steps, top: first + STEP[level] * rocks + 14, marks: level < 2, gauge: level < 3 };
  },

  start(spec, cast) {
    return {
      tick: 0, end: -1, over: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ passed: 0, wakes: 0, last: 0, line: spec.first })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.members.forEach((member, j) => {
      if (member.passed >= spec.rocks || !input[j]?.tap || tick < QUIET) return;
      const gap = tick - member.last;
      member.last = tick;
      // A hurried rock starts the wait again and leaves the line where it was.
      if (gap <= member.line - SLACK) { member.wakes += 1; state.bad.push(j); return; }
      member.passed += 1;
      member.line = Math.max(member.line, gap) + 1;
      state.good.push(j);
    });
    if (state.end < 0 && state.members.every((member) => member.passed >= spec.rocks)) state.end = tick + TAIL;
    state.over = tick >= spec.limit - 1 || (state.end >= 0 && tick >= state.end);
  },

  publish(state, out) {
    out.shared.tick = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].passed = member.passed;
      out.player[j].wakes = Math.min(255, member.wakes);
      out.player[j].since = Math.min(255, state.tick - member.last);
      out.player[j].line = Math.min(255, member.line);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.passed / spec.rocks));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.over,

  perfect: (spec, tick) => ({ act: spec.taps.includes(tick) ? 1 : 0 }),
};
