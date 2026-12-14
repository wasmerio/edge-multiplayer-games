// Stamp the Snow: tramp a path to the door, left foot then right foot; a repeated foot or a quick step on ice slips.
const LEAD = 15;
const FREEZE = 15;
const ICE_GAP = 12;
const ICE_PACE = 18;
// By level; level 0 is the practice: ten steps on plain snow.
const LENGTH = [10, 30, 36, 44];
const PATCHES = [0, 1, 2, 4];
const PATCH_LEN = [0, 3, 3, 2];
const PACE = [10, 8, 7, 6];
const LEFT = 1;
const RIGHT = 2;

// A foot's counter went from `from` to `to`: how many steps that is.
const moved = (from, to) => (to - from) & 255;

export default {
  id: "stamp-the-snow",
  category: "fingers",
  verb: "Tramp to the door",
  cast: 1,
  scales: true,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: ["left", "right"],
  player: ["pos", "frozen", "foot"],
  shared: [],

  setup(rng, { level }) {
    const total = LENGTH[level];
    const ice = Array.from({ length: total }, () => false);
    const region = Math.floor(total * 0.75);
    const seg = Math.floor((region - 3) / Math.max(1, PATCHES[level]));
    for (let p = 0; p < PATCHES[level]; p++) {
      const from = 3 + seg * p + rng.int(0, seg - PATCH_LEN[level] - 1);
      for (let i = 0; i < PATCH_LEN[level]; i++) ice[from + i] = true;
    }
    const times = [];
    let at = LEAD;
    for (let k = 0; k < total; k++) {
      if (k > 0) at += ice[k] ? ICE_PACE : PACE[level];
      times.push(at);
    }
    return { level, total, ice, times, end: level === 0 ? 220 : 450 };
  },

  start(spec, cast) {
    return {
      members: Array.from({ length: cast }, () => ({ pos: 0, frozen: 0, foot: 0, last: -99, left: 0, right: 0 })),
      good: [], bad: [], beat: false, tick: 0,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    state.members.forEach((member, j) => {
      const now = input[j] ?? {};
      let left = moved(member.left, now.left ?? 0);
      let right = moved(member.right, now.right ?? 0);
      member.left = now.left ?? 0;
      member.right = now.right ?? 0;
      if (member.frozen > 0) member.frozen -= 1;
      const feet = [];
      for (let guard = 0; guard < 6 && (left || right); guard++) {
        const wantLeft = left && (!right || member.foot !== LEFT);
        if (wantLeft) { left -= 1; feet.push(LEFT); } else { right -= 1; feet.push(RIGHT); }
      }
      if (now.tap) feet.push(member.foot === LEFT ? RIGHT : LEFT);
      for (const foot of feet) {
        const gap = tick - member.last;
        member.last = tick;
        if (member.pos >= spec.total || member.frozen > 0) continue;
        if (foot === member.foot || (spec.ice[member.pos] && gap < ICE_GAP)) {
          member.frozen = FREEZE;
          state.bad.push(j);
          continue;
        }
        member.foot = foot;
        member.pos += 1;
        state.good.push(j);
        state.beat = true;
      }
    });
  },

  publish(state, out) {
    state.members.forEach((member, j) => {
      out.player[j].pos = member.pos;
      out.player[j].frozen = member.frozen;
      out.player[j].foot = member.foot;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    return state.members.reduce((sum, member) => sum + member.pos / spec.total, 0) / Math.max(1, state.members.length);
  },

  done: (state, spec) => state.members.every((member) => member.pos >= spec.total) || (spec.level === 0 && state.tick >= spec.end),

  perfect(spec, tick) {
    let steps = 0;
    while (steps < spec.times.length && spec.times[steps] <= tick) steps += 1;
    return { act: 0, left: Math.ceil(steps / 2) & 255, right: Math.floor(steps / 2) & 255 };
  },
};
