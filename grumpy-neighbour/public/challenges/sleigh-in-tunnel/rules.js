// Sleigh in Tunnel: a sleigh glides into a tunnel; one press at the moment it would come out at the far mark.
const LEAD = 15;
const REVEAL = 24;
export const MISSED = 255;
// By level; level 0 is the practice: one slow sleigh, a short tunnel that can be seen through.
const COUNT = [1, 3, 4, 4];
const SPANS = [[130, 140, 150], [100, 110, 120, 130], [80, 95, 110, 125], [90, 100, 110, 120]];
const ENTRY = [[30, 40], [18, 26], [18, 26], [18, 26]];
const WIDTH = [[30, 36], [40, 50], [48, 56], [56, 64]];
const FULL = [8, 5, 5, 5];
const FAR = [20, 15, 15, 15];

// Where sleigh `one` is on the lane at a tick, as a part of the whole; under 0 before it sets off.
export const placeOf = (one, tick) => (tick - one.start) / one.span;

const pointsOf = (spec, error) => {
  if (error === null || error === MISSED) return 0;
  const off = Math.abs(error);
  return off <= spec.full ? 1 : off >= spec.far ? 0 : 1 - (off - spec.full) / (spec.far - spec.full);
};

export default {
  id: "sleigh-in-tunnel",
  category: "fingers",
  verb: "Time the hidden sleigh",
  cast: 1,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: [],
  player: ["got", "hits", "e0", "e1", "e2", "e3"],
  shared: ["tick"],

  setup(rng, { level }) {
    const from = rng.int(ENTRY[level][0], ENTRY[level][1]);
    const to = from + rng.int(WIDTH[level][0], WIDTH[level][1]);
    const spans = rng.shuffle([...SPANS[level]]).slice(0, COUNT[level]);
    const sleighs = [];
    spans.forEach((span, i) => {
      const hidden = Math.round(((to - from) * span) / 100);
      const before = sleighs[i - 1];
      // At level 3 the second of each pair goes in while the first is still inside.
      const paired = level === 3 && i % 2 === 1;
      const enter = !before ? LEAD + Math.round((from * span) / 100) : paired ? before.exit + rng.int(30, 38) - hidden : before.exit + rng.int(18, 30);
      sleighs.push({ span, start: enter - Math.round((from * span) / 100), enter, exit: enter + hidden });
    });
    const far = FAR[level];
    return { level, from, to, clear: level === 0, full: FULL[level], far, sleighs, total: sleighs[sleighs.length - 1].exit + far + REVEAL };
  },

  start(spec, cast) {
    return {
      tick: 0, last: 0, finished: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ errors: spec.sleighs.map(() => null) })),
    };
  },

  step(state, spec, input, tick) {
    state.tick = tick;
    state.good = [];
    state.bad = [];
    let open = false;
    state.members.forEach((member, j) => {
      let next = member.errors.indexOf(null);
      while (next >= 0 && next < spec.sleighs.length && tick > spec.sleighs[next].exit + spec.far) {
        member.errors[next] = MISSED;
        state.bad.push(j);
        state.last = tick;
        next = member.errors.indexOf(null);
      }
      if (next < 0) return;
      open = true;
      const one = spec.sleighs[next];
      if (!input[j]?.tap || tick < one.enter) return;
      member.errors[next] = tick - one.exit;
      state.last = tick;
      (pointsOf(spec, member.errors[next]) >= 0.5 ? state.good : state.bad).push(j);
    });
    state.finished = tick >= spec.total || (!open && tick - state.last >= REVEAL);
  },

  publish(state, out) {
    out.shared.tick = state.tick;
    state.members.forEach((member, j) => {
      const row = out.player[j];
      row.got = member.errors.filter((error) => error !== null).length;
      row.hits = member.errors.filter((error) => error !== null && error !== MISSED && Math.abs(error) <= 10).length;
      // 0 not answered yet, 255 never answered, else the press's distance from the exit in ticks, plus 128.
      member.errors.forEach((error, i) => { row[`e${i}`] = error === null ? 0 : error === MISSED ? MISSED : 128 + Math.max(-100, Math.min(100, error)); });
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => member.errors.reduce((sum, error) => sum + pointsOf(spec, error), 0) / spec.sleighs.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect: (spec, tick) => ({ act: spec.sleighs.some((one) => one.exit === tick) ? 1 : 0 }),
};
