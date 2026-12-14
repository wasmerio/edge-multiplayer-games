// Stamp the Parcels: clap each parcel's number of stamps, pausing between parcels; a wrong row starts again.
const LEAD = 12;
const INNER = 7;
const BREAK = 24;
const SPLIT = 18;
const QUIET = 36;
// By level; level 0 is the trial: one row of two parcels. `cap` limits the claps of a row so the show fits its time.
const ROWS = [1, 2, 3, 3];
const PARCELS = [2, 3, 3, 3];
const MAX = [3, 3, 3, 4];
const CAP = [4, 7, 7, 8];
const SLACK = [90, 70, 40, 30];

// Ticks after the row start, as the flawless player claps them.
function presses(nums) {
  const out = [];
  let at = LEAD;
  nums.forEach((count, i) => {
    if (i > 0) at += BREAK - INNER;
    for (let k = 0; k < count; k++) { out.push(at); at += INNER; }
  });
  return out;
}

function makeRow(rng, level) {
  let nums = [];
  for (let tries = 0; tries < 60; tries++) {
    nums = Array.from({ length: PARCELS[level] }, () => rng.int(1, MAX[level]));
    const sum = nums.reduce((a, b) => a + b, 0);
    if (sum <= CAP[level] && sum > nums.length) break;
  }
  const times = presses(nums);
  const span = times[times.length - 1] + QUIET;
  return { nums, times, span, budget: span + SLACK[level] };
}

function judge(member, row) {
  member.groups.push(...(member.cur > 0 ? [member.cur] : []));
  const right = row.nums.reduce((sum, count, i) => sum + (member.groups[i] === count ? 1 : 0), 0);
  member.best[member.row] = Math.max(member.best[member.row], right / row.nums.length);
  member.tries += 1;
  member.groups = [];
  member.cur = 0;
  member.last = -1;
  return right === row.nums.length;
}

function next(member, tick) {
  member.row += 1;
  member.start = tick;
  member.tries = 0;
}

export default {
  id: "stamp-the-parcels",
  category: "body",
  verb: "Clap the stamps",
  cast: 1,
  sensors: ["level"],
  length: "short",
  timeout: "score",
  signals: ["claps"],
  player: ["row", "cur", "groups", "mask", "left", "tries"],
  shared: [],

  setup(rng, { level }) {
    const rows = Array.from({ length: ROWS[level] }, () => makeRow(rng, level));
    return { level, id: rng.int(0, 65535), hide: level === 3, rows, quiet: QUIET, split: SPLIT };
  },

  start(spec, cast) {
    return {
      members: Array.from({ length: cast }, () => ({
        row: 0, start: 0, prev: -1, groups: [], cur: 0, last: -1, tries: 0, nums: spec.rows[0].nums, left: 0, best: spec.rows.map(() => 0),
      })),
      good: [], bad: [],
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.members.forEach((member, j) => {
      const now = input[j]?.claps ?? 0;
      const jump = member.prev < 0 ? 0 : (now - member.prev) & 255;
      member.prev = now;
      if (member.row >= spec.rows.length) return;
      const row = spec.rows[member.row];
      const heard = (jump <= 8 ? jump : 0) + (input[j]?.tap ? 1 : 0);
      if (heard > 0) {
        if (member.cur > 0 && tick - member.last > SPLIT) { member.groups.push(member.cur); member.cur = 0; }
        member.cur += heard;
        member.last = tick;
        (member.cur > (row.nums[member.groups.length] ?? 0) ? state.bad : state.good).push(j);
      } else if (member.last >= 0 && tick - member.last >= QUIET) {
        if (judge(member, row)) next(member, tick);
      }
      if (tick - member.start >= row.budget) {
        if (member.last >= 0) judge(member, row);
        next(member, tick);
      }
      const current = spec.rows[member.row];
      member.nums = current ? current.nums : [];
      member.left = current ? Math.min(255, Math.ceil(Math.max(0, current.budget - (tick - member.start)) / 2)) : 0;
    });
  },

  publish(state, out) {
    state.members.forEach((member, j) => {
      out.player[j].row = member.row;
      out.player[j].cur = Math.min(255, member.cur);
      out.player[j].groups = member.groups.length;
      out.player[j].mask = member.groups.reduce((bits, count, i) => bits | (count === member.nums[i] ? 1 << i : 0), 0);
      out.player[j].left = member.left;
      out.player[j].tries = Math.min(255, member.tries);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score: (state) => state.members.reduce((sum, member) => sum + member.best.reduce((a, b) => a + b, 0) / member.best.length, 0) / Math.max(1, state.members.length),

  done: (state, spec) => state.members.every((member) => member.row >= spec.rows.length),

  perfect(spec, tick) {
    let start = 0;
    for (const row of spec.rows) {
      if (row.times.some((at) => tick === start + at)) return { act: 1 };
      start += row.span;
    }
    return { act: 0 };
  },
};
