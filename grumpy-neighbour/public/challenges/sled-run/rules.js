// Sled Run: steer a sled to the free track past each row of drifts, and shout (or press) to jump each log.
export const START = 1;
export const JUMP = 18;
const REST = 6;
export const SHOUT = 128;
const QUIET = 90;
const TAIL = 20;
// By level; level 0 is the practice: one drift row, then one log, well apart.
const COUNT = [2, 8, 12, 16];
const LEAD = [60, 50, 45, 40];
const GAPS = [[55, 55], [34, 46], [24, 36], [18, 28]];
const AHEAD = [100, 90, 80, 60];

const each = (member, spec) => Math.max(0, Math.min(1, (member.cleared - member.hits * 0.5) / spec.obstacles.length));

export default {
  id: "sled-run",
  category: "voice",
  verb: "Steer and shout HUP",
  cast: 1,
  sensors: ["level"],
  length: "medium",
  timeout: "score",
  signals: ["track", "level"],
  player: ["track", "air", "level", "cleared", "hits"],
  shared: ["cursor", "next"],

  // An obstacle is { at, kind, free }: kind 0 is a drift row that leaves track `free` open, kind 1 is a log.
  setup(rng, { level }) {
    const obstacles = [];
    let at = LEAD[level];
    let free = START;
    for (let i = 0; i < COUNT[level]; i++) {
      const log = level === 0 ? i === 1 : i > 0 && obstacles[i - 1].kind === 0 && rng.int(0, 2) === 0;
      if (i > 0) at += log && level >= 2 ? GAPS[level][0] : rng.int(GAPS[level][0], GAPS[level][1]);
      if (!log) free = rng.pick([0, 1, 2].filter((track) => track !== free));
      obstacles.push({ at, kind: log ? 1 : 0, free });
    }
    if (!obstacles.some((obstacle) => obstacle.kind === 1)) obstacles[obstacles.length - 1].kind = 1;
    return { level, ahead: AHEAD[level], jump: JUMP, obstacles, total: at + TAIL };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, next: 0,
      members: Array.from({ length: cast }, () => ({ track: START, air: 0, rest: 0, calm: true, level: 0, cleared: 0, hits: 0 })),
      good: [], bad: [], finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    const due = spec.obstacles[state.next]?.at === tick ? spec.obstacles[state.next] : null;
    state.members.forEach((member, j) => {
      const got = input[j] ?? {};
      member.level = got.level || 0;
      // A shout is a rise out of quiet: a steady noise jumps once.
      const shout = member.calm && member.level >= SHOUT;
      if (member.level >= SHOUT) member.calm = false;
      else if (member.level < QUIET) member.calm = true;
      if (member.air > 0) member.air -= 1;
      else if (member.rest > 0) member.rest -= 1;
      if (member.air === 0 && member.rest === 0 && (got.tap || shout)) { member.air = JUMP; member.rest = REST; }
      // In the air the sled cannot steer.
      if (member.air === 0 && got.track >= 1 && got.track <= 3) member.track = got.track - 1;
      if (!due) return;
      const clear = due.kind === 1 ? member.air > 0 : member.track === due.free;
      if (clear) { member.cleared += 1; state.good.push(j); } else { member.hits += 1; state.bad.push(j); }
    });
    if (due) state.next += 1;
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = state.tick;
    out.shared.next = state.next;
    state.members.forEach((member, j) => {
      out.player[j].track = member.track;
      out.player[j].air = member.air;
      out.player[j].level = member.level;
      out.player[j].cleared = member.cleared;
      out.player[j].hits = member.hits;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + each(member, spec), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const drifts = spec.obstacles.filter((obstacle) => obstacle.kind === 0);
    const drift = drifts.find((obstacle) => obstacle.at >= tick) ?? drifts[drifts.length - 1];
    const log = spec.obstacles.find((obstacle) => obstacle.kind === 1 && tick >= obstacle.at - 10 && tick <= obstacle.at - 6);
    return { act: log && tick === log.at - 8 ? 1 : 0, track: drift.free + 1, level: log ? 220 : 0 };
  },
};
