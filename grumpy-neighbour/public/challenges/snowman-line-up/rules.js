// Snowman Line-Up: each performer measures a snowman against the door, then presses in height order, the neighbour's snowmen among them.
const LEAD = 30;
const STEP = 10;
const TAIL = 30;
const MAXH = 24;
const SLACK = 4;
// By level; level 0 is the trial: three snowmen of very different heights.
const ROUNDS = [1, 2, 2, 2];
const NEIGHBOURS = [1, 2, 2, 3];
const GAP = [4, 3, 1, 1];

const before = (dir, a, b) => dir * (a - b) < 0;

// Where a challenge tick falls: which round and how far into it.
export function locate(spec, tick) {
  for (let index = 0; index < spec.rounds.length; index++) {
    const round = spec.rounds[index];
    if (tick < round.start + round.len) return { index, rt: tick - round.start };
  }
  return { index: spec.rounds.length, rt: 0 };
}

// How many snowmen of the round stand before this height in the line.
const rankOf = (round, h) => [...round.heights, ...round.neighbours.map((n) => n.h)].filter((x) => x > 0 && before(round.dir, x, h)).length;

export default {
  id: "snowman-line-up",
  category: "brain",
  verb: "Line them up",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["h", "at", "flag", "ok"],
  shared: ["round", "t", "dir"],

  setup(rng, { level, cast }) {
    const rounds = [];
    let start = 0;
    for (let r = 0; r < ROUNDS[level]; r++) {
      const holders = level === 0 ? Math.min(cast, 3) : cast;
      const nn = NEIGHBOURS[level];
      const dir = level === 3 && rng.int(0, 1) === 1 ? -1 : 1;
      const base = rng.int(1, 4);
      const n = holders + nn;
      const gap = Math.max(1, Math.min(GAP[level], Math.floor((MAXH - base) / (n - 1))));
      const pool = Array.from({ length: n }, (_, i) => base + i * gap);
      const extreme = dir > 0 ? pool.shift() : pool.pop();
      const rest = rng.shuffle(pool.slice());
      const neighbours = [extreme, ...rest.slice(0, nn - 1)].map((h) => ({ h, at: 0 }));
      const heights = Array.from({ length: cast }, (_, j) => (j < holders ? rest[nn - 1 + j] : 0));
      const round = { start, len: LEAD + (holders + nn) * STEP + TAIL, dir, heights, neighbours };
      for (const n of neighbours) n.at = LEAD + rankOf(round, n.h) * STEP;
      rounds.push(round);
      start += round.len;
    }
    return { level, rounds, total: start };
  },

  start(spec, cast) {
    return {
      round: 0, rt: 0, heights: spec.rounds[0].heights, dir: spec.rounds[0].dir, finished: false, beat: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ pressed: false, at: 0, flag: 0, ok: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const at = locate(spec, tick);
    if (at.index >= spec.rounds.length) { state.finished = true; return; }
    const round = spec.rounds[at.index];
    if (at.index !== state.round) {
      state.round = at.index;
      for (const member of state.members) { member.pressed = false; member.flag = 0; member.at = 0; }
    }
    state.rt = at.rt;
    state.heights = round.heights;
    state.dir = round.dir;
    state.beat = round.neighbours.some((n) => n.at === at.rt);
    const pressing = [];
    state.members.forEach((member, j) => {
      if (round.heights[j] > 0 && !member.pressed && input[j]?.tap) { member.pressed = true; member.at = at.rt; pressing.push(j); }
    });
    for (const j of pressing) {
      const h = round.heights[j];
      const waiting = round.neighbours.some((n) => before(round.dir, n.h, h) && n.at > at.rt + SLACK)
        || state.members.some((other, k) => !other.pressed && round.heights[k] > 0 && before(round.dir, round.heights[k], h));
      const member = state.members[j];
      member.flag = waiting ? 2 : 1;
      if (waiting) state.bad.push(j);
      else { member.ok += 1; state.good.push(j); }
    }
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.t = state.rt;
    out.shared.dir = state.dir > 0 ? 1 : 0;
    state.members.forEach((member, j) => {
      out.player[j].h = state.heights[j];
      out.player[j].at = member.at;
      out.player[j].flag = member.flag;
      out.player[j].ok = Math.min(255, member.ok);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const holders = state.members.filter((_, j) => spec.rounds[0].heights[j] > 0);
    if (!holders.length) return 0;
    return holders.reduce((sum, member) => sum + member.ok / spec.rounds.length, 0) / holders.length;
  },

  done: (state) => state.finished,

  perfect(spec, tick, j) {
    const at = locate(spec, tick);
    const round = spec.rounds[at.index];
    const h = round?.heights[j] ?? 0;
    return { act: h > 0 && at.rt === LEAD + rankOf(round, h) * STEP ? 1 : 0 };
  },
};
