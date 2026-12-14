// Hoist the Star: one caroller pulls the star across, the other up and down, to the tree's branches in order.
export const W = 360;
export const H = 192;
const CELL = 12;
const SPEED = 3;
const LEAD = 12;
const PAUSE = 12;
// By level; level 0 is the practice: three branches in an L.
const BRANCHES = [3, 5, 6, 8];
const REACH = [36, 30, 26, 24];
const MIN_X = 48;
const MAX_X = 312;
const MIN_Y = 36;
const MAX_Y = 156;

const sign = (value) => Math.sign(value);
const dirOf = (code) => (code === 1 ? -1 : code === 2 ? 1 : 0);
const codeOf = (dir) => (dir < 0 ? 1 : dir > 0 ? 2 : 0);
const cell = (value) => Math.round(value / CELL) * CELL;

function route(rng, level) {
  if (level === 0) {
    const mirror = rng.int(0, 1);
    const flip = (x) => (mirror ? W - x : x);
    const y0 = 12 * rng.int(3, 5);
    const x1 = 48 + 12 * rng.int(8, 10);
    const x2 = x1 + 12 * rng.int(8, 10);
    const y1 = y0 + 12 * rng.int(7, 8);
    return { start: { x: flip(48), y: y0 }, list: [{ x: flip(x1), y: y0 }, { x: flip(x2), y: y0 }, { x: flip(x2), y: y1 }] };
  }
  const gap = REACH[level] * 2 + 12;
  const spot = () => ({ x: cell(rng.int(MIN_X, MAX_X)), y: cell(rng.int(MIN_Y, MAX_Y)) });
  const start = spot();
  const list = [];
  let from = start;
  for (let i = 0; i < BRANCHES[level]; i++) {
    let next = spot();
    for (let tries = 0; tries < 200; tries++) {
      const dx = Math.abs(next.x - from.x);
      const dy = Math.abs(next.y - from.y);
      const diagonal = level < 2 || (dx >= 48 && dy >= 24);
      if (Math.max(dx, dy) >= gap && diagonal) break;
      next = spot();
    }
    if (Math.max(Math.abs(next.x - from.x), Math.abs(next.y - from.y)) < gap) next = { x: from.x < W / 2 ? MAX_X : MIN_X, y: from.y };
    list.push(next);
    from = next;
  }
  return { start, list };
}

// What a flawless pair pulls at each tick: both ropes at once, then a pause on the branch.
function plan(start, list, level) {
  const px = [];
  const py = [];
  const hold = (count) => { for (let i = 0; i < count; i++) { px.push(0); py.push(0); } };
  hold(LEAD);
  let at = start;
  let swapAt = -1;
  list.forEach((branch, i) => {
    const sx = Math.abs(branch.x - at.x) / SPEED;
    const sy = Math.abs(branch.y - at.y) / SPEED;
    for (let t = 0; t < Math.max(sx, sy); t++) { px.push(t < sx ? sign(branch.x - at.x) : 0); py.push(t < sy ? sign(branch.y - at.y) : 0); }
    if (level === 3 && i === Math.floor(list.length / 2) - 1) swapAt = px.length + 3;
    hold(PAUSE);
    at = branch;
  });
  return { px, py, swapAt };
}

const owners = (spec, tick, n) => {
  const swapped = spec.swapAt >= 0 && tick >= spec.swapAt;
  return { x: (swapped ? 1 : 0) % n, y: (swapped ? 0 : 1) % n };
};

export default {
  id: "hoist-the-star",
  category: "fingers",
  verb: "Hoist the star",
  cast: 2,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["dx", "dy"],
  player: ["pull"],
  shared: ["sx", "sy", "reached", "swap", "dx", "dy"],

  setup(rng, { level, cast }) {
    const { start, list } = route(rng, level);
    return { level, cast: Math.max(1, cast), reach: REACH[level], start, branches: list, ...plan(start, list, level) };
  },

  start(spec, cast) {
    return { x: spec.start.x, y: spec.start.y, reached: 0, dx: 0, dy: 0, swap: 0, good: [], n: cast };
  },

  step(state, spec, input, tick) {
    state.good = [];
    const own = owners(spec, tick, Math.max(1, state.n));
    state.swap = spec.swapAt >= 0 && tick >= spec.swapAt ? 1 : 0;
    state.dx = dirOf(input[own.x]?.dx);
    state.dy = dirOf(input[own.y]?.dy);
    state.x = Math.max(0, Math.min(W, state.x + state.dx * SPEED));
    state.y = Math.max(0, Math.min(H, state.y + state.dy * SPEED));
    state.own = own;
    const next = spec.branches[state.reached];
    if (next && Math.max(Math.abs(state.x - next.x), Math.abs(state.y - next.y)) <= spec.reach) {
      state.reached += 1;
      for (let j = 0; j < state.n; j++) state.good.push(j);
    }
  },

  publish(state, out) {
    out.shared.sx = state.x;
    out.shared.sy = state.y;
    out.shared.reached = state.reached;
    out.shared.swap = state.swap;
    out.shared.dx = codeOf(state.dx);
    out.shared.dy = codeOf(state.dy);
    for (let j = 0; j < state.n; j++) out.player[j].pull = j === state.own?.x ? codeOf(state.dx) : j === state.own?.y ? codeOf(state.dy) : 0;
    for (const j of state.good) out.good(j);
  },

  score: (state, spec) => state.reached / spec.branches.length,

  done: (state, spec) => state.reached >= spec.branches.length,

  perfect(spec, tick, j) {
    const own = owners(spec, tick, spec.cast);
    return {
      act: 0,
      dx: j === own.x ? codeOf(spec.px[tick] ?? 0) : 0,
      dy: j === own.y ? codeOf(spec.py[tick] ?? 0) : 0,
    };
  },
};
