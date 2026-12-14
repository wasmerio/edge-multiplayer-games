// Star Jumps: each big jump lights one bulb; jump high, land, stand still for a blink, then jump again.
export const PEAK = 128;
export const REST = 60;
const HOLD = 2;
const LEAD = 20;
const TAIL = 30;
const PRESS = 220;
// By level: bulbs, ticks of stillness needed before the next jump counts. Level 0 is the trial.
const BULBS = [3, 6, 8, 10];
const STILL = [3, 4, 8, 8];
const LENGTH = [240, 450, 450, 450];

export default {
  id: "star-jumps",
  category: "body",
  verb: "Star jump",
  cast: 1,
  scales: true,
  sensors: ["motion"],
  length: "short",
  timeout: "score",
  signals: ["centre"],
  player: ["jumps", "level", "up", "still"],
  shared: ["cursor"],

  setup(rng, { level }) {
    const total = LENGTH[level];
    const bulbs = BULBS[level];
    const gap = Math.floor((total - LEAD - TAIL) / bulbs);
    const times = [];
    for (let i = 0; i < bulbs; i++) times.push(LEAD + i * gap + rng.int(0, Math.max(0, gap - 14 - STILL[level])));
    return { level, total, bulbs, still: STILL[level], times };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, finished: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ jumps: 0, level: 0, low: spec.still, high: 0, up: false, armed: true })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.tick = tick;
    state.members.forEach((member, j) => {
      const level = Math.max(input[j]?.centre || 0, input[j]?.act ? 255 : 0);
      member.level = level;
      if (level < REST) {
        member.low += 1;
        if (member.up) { member.up = false; member.jumps += 1; member.low = 0; state.good.push(j); }
        member.high = 0;
        if (member.low >= spec.still) member.armed = true;
      } else {
        member.low = 0;
        if (level >= PEAK) {
          member.high += 1;
          if (member.armed && member.high >= HOLD) { member.up = true; member.armed = false; }
        }
      }
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    state.members.forEach((member, j) => {
      out.player[j].jumps = Math.min(255, member.jumps);
      out.player[j].level = member.level;
      out.player[j].up = member.up ? 1 : 0;
      out.player[j].still = Math.min(255, member.low);
    });
    for (const j of state.good) out.good(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.jumps / spec.bulbs));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const on = spec.times.some((time) => tick >= time && tick < time + 4);
    return { act: on ? 1 : 0, centre: on ? PRESS : 0 };
  },
};
