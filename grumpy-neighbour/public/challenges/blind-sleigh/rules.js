// Blind Sleigh: a driver steers between three rows through fog, past chimneys that only the lookout sees.
const PASS = 5;
const FIRST = 90;
const TAIL = 10;
const SWAP_REST = 45;
// By level; level 0 is the practice: two slow chimneys, far apart.
const COUNT = [2, 10, 12, 14];
const APART = [[80], [75, 81], [60, 66], [48, 54]];

// Cast member 0 drives; at level 3 a cast of two swaps seats halfway.
const driverAt = (spec, tick) => (spec.swap && tick >= spec.swap ? 1 : 0);

export default {
  id: "blind-sleigh",
  category: "fingers",
  verb: "Steer through the fog",
  cast: 2,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["row"],
  player: [],
  shared: ["tick", "row", "driver", "next", "mask"],

  setup(rng, { level, cast }) {
    const chimneys = [];
    let at = level === 0 ? 70 : FIRST;
    let gap = 1;
    let swap = 0;
    for (let i = 0; i < COUNT[level]; i++) {
      const last = gap;
      gap = rng.pick([0, 1, 2].filter((row) => row !== last));
      chimneys.push({ at, gap });
      if (level === 3 && cast > 1 && i === COUNT[level] / 2 - 1) { swap = at + PASS; at += SWAP_REST; }
      at += rng.pick(APART[level]);
    }
    return { level, cast, start: 1, pass: PASS, swap, chimneys, total: chimneys[chimneys.length - 1].at + PASS + TAIL };
  },

  start(spec, cast) {
    return { size: cast, tick: 0, row: spec.start, driver: 0, next: 0, on: 0, movedAt: -1, mask: 0, hits: 0, good: -1, bad: -1 };
  },

  step(state, spec, input, tick) {
    state.tick = tick;
    state.good = -1;
    state.bad = -1;
    const driver = Math.min(driverAt(spec, tick), state.size - 1);
    state.driver = driver;
    const want = (input[driver]?.row ?? 0) - 1;
    if (want >= 0 && want <= 2 && want !== state.row) { state.row = want; state.movedAt = tick; }
    const chimney = spec.chimneys[state.next];
    if (!chimney || tick < chimney.at) return;
    if (state.row === chimney.gap) state.on += 1;
    if (tick < chimney.at + PASS - 1) return;
    // Cleared: in the gap while it passes, and steered there since the chimney before.
    const before = state.next > 0 ? spec.chimneys[state.next - 1].at : -1;
    if (state.on >= PASS - 1 && state.movedAt > before) {
      state.mask |= 1 << state.next;
      state.hits += 1;
      state.good = driver;
    } else state.bad = driver;
    state.next += 1;
    state.on = 0;
  },

  publish(state, out) {
    out.shared.tick = state.tick;
    out.shared.row = state.row;
    out.shared.driver = state.driver;
    out.shared.next = state.next;
    out.shared.mask = state.mask;
    if (state.good >= 0) out.good(state.good);
    if (state.bad >= 0) out.bad(state.bad);
  },

  score: (state, spec) => state.hits / spec.chimneys.length,

  done: (state, spec) => state.tick >= spec.total,

  perfect(spec, tick, j) {
    if (j !== Math.min(driverAt(spec, tick), spec.cast - 1)) return { act: 0, row: 0 };
    const next = spec.chimneys.find((chimney) => tick < chimney.at + PASS) ?? spec.chimneys[spec.chimneys.length - 1];
    return { act: 0, row: next.gap + 1 };
  },
};
