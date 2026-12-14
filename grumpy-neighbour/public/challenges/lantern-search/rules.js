// Lantern Search: mittens hide in a dark garden; a lantern resting on one picks it up.
export const GARDEN = { w: 220, h: 100 };
export const REST = 15;
const COLS = 6;
const ROWS = 3;
const JITTER = 6;
const MOVE = 20;
const LEG = 50;
const TRIAL_END = 240;
// By level; level 0 is the practice: a wide light, a wide reach, one mitten each.
const EXTRA = [0, 4, 6, 8];
const LIGHT = [60, 42, 34, 28];
const REACH = [14, 10, 9, 8];

// A garden position as the signal a device sends: 1 to 255, 0 is no lantern.
export const toSignal = (value, size) => 1 + Math.round((Math.max(0, Math.min(size, value)) / size) * 254);
export const toGarden = (signal, size) => ((signal - 1) * size) / 254;

export default {
  id: "lantern-search",
  category: "brain",
  verb: "Find the mittens",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["x", "y"],
  player: ["x", "y", "found", "rest"],
  shared: ["mask", "found", "coal"],

  setup(rng, { level, cast }) {
    const mittens = level === 0 ? Math.max(2, cast) : EXTRA[level] + cast;
    const coal = level === 3 ? (cast < 4 ? 2 : 3) : 0;
    const cells = rng.shuffle(Array.from({ length: COLS * ROWS }, (_, i) => i)).slice(0, mittens + coal);
    const items = cells.map((cell, i) => ({
      x: Math.round(((cell % COLS) + 0.5) * (GARDEN.w / COLS) + rng.int(-JITTER, JITTER)),
      y: Math.round((Math.floor(cell / COLS) + 0.5) * (GARDEN.h / ROWS) + rng.int(-JITTER, JITTER)),
      coal: i >= mittens,
    }));
    return { level, cast, mittens, light: LIGHT[level], reach: REACH[level], items };
  },

  start(spec, cast) {
    return {
      tick: 0, found: 0, coal: 0, taken: spec.items.map(() => false),
      members: Array.from({ length: cast }, () => ({ x: 0, y: 0, on: -1, rest: 0, found: 0 })),
      good: [], bad: [],
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.members.forEach((member, j) => {
      member.x = Math.max(0, Math.min(255, input[j]?.x | 0));
      member.y = Math.max(0, Math.min(255, input[j]?.y | 0));
      if (!member.x || !member.y) { member.on = -1; member.rest = 0; return; }
      const gx = toGarden(member.x, GARDEN.w);
      const gy = toGarden(member.y, GARDEN.h);
      const on = spec.items.findIndex((item, i) => !state.taken[i] && Math.hypot(item.x - gx, item.y - gy) <= spec.reach);
      member.rest = on >= 0 && on === member.on ? member.rest + 1 : 0;
      member.on = on;
      if (on < 0 || member.rest < REST) return;
      state.taken[on] = true;
      member.on = -1;
      member.rest = 0;
      if (spec.items[on].coal) { state.coal += 1; state.bad.push(j); return; }
      state.found += 1;
      member.found += 1;
      state.good.push(j);
    });
  },

  publish(state, out) {
    out.shared.mask = state.taken.reduce((bits, taken, i) => bits | (taken ? 1 << i : 0), 0);
    out.shared.found = state.found;
    out.shared.coal = state.coal;
    state.members.forEach((member, j) => {
      out.player[j].x = member.x;
      out.player[j].y = member.y;
      out.player[j].found = member.found;
      out.player[j].rest = member.rest;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score: (state, spec) => Math.max(0, Math.min(1, (state.found - state.coal) / spec.mittens)),

  done: (state, spec) => state.found >= spec.mittens || (spec.level === 0 && state.tick >= TRIAL_END),

  // Each performer walks to every mitten that is theirs by turn and rests on it.
  perfect(spec, tick, j) {
    const mine = spec.items.filter((item, i) => !item.coal && i % spec.cast === j);
    if (!mine.length) return { act: 1, x: 0, y: 0 };
    const leg = Math.max(0, Math.min(mine.length - 1, Math.floor(tick / LEG)));
    const from = leg > 0 ? mine[leg - 1] : { x: GARDEN.w / 2, y: GARDEN.h / 2 };
    const part = Math.max(0, Math.min(1, (tick - leg * LEG) / MOVE));
    return {
      act: 1,
      x: toSignal(from.x + (mine[leg].x - from.x) * part, GARDEN.w),
      y: toSignal(from.y + (mine[leg].y - from.y) * part, GARDEN.h),
    };
  },
};
