// Cocoa Pipes: the pipe from the urn to the mugs is cut into tiles; the cast turns tiles until cocoa reaches every mug.
const N = 1;
const E = 2;
const S = 4;
const W = 8;
// By level: columns, rows, mugs, tiles turned out of place. Level 0 is the practice: one row, one wrong tile.
const SHAPES = [[3, 1, 1, 1], [3, 2, 2, 3], [3, 3, 2, 5], [4, 3, 3, 7]];
const LEAD = 20;
const PACE = 10;
const SIDES = [[N, 0, -1, S], [E, 1, 0, W], [S, 0, 1, N], [W, -1, 0, E]];

// A tile's openings after so many quarter turns clockwise.
export function turn(mask, quarters) {
  for (let i = 0; i < (quarters & 3); i++) mask = ((mask << 1) | (mask >> 3)) & 15;
  return mask;
}

// Where the cocoa is: every tile's openings now, which tiles are wet, which mugs are filled.
export function flow(spec, rot) {
  const masks = spec.start.map((mask, i) => turn(mask, rot[i] ?? 0));
  const wet = masks.map(() => false);
  const first = spec.urn * spec.cols;
  const queue = masks[first] & W ? [first] : [];
  if (queue.length) wet[first] = true;
  while (queue.length) {
    const at = queue.pop();
    const x = at % spec.cols;
    const y = (at - x) / spec.cols;
    for (const [side, dx, dy, back] of SIDES) {
      const nx = x + dx;
      const ny = y + dy;
      const to = ny * spec.cols + nx;
      if (!(masks[at] & side) || nx < 0 || nx >= spec.cols || ny < 0 || ny >= spec.rows || wet[to] || !(masks[to] & back)) continue;
      wet[to] = true;
      queue.push(to);
    }
  }
  const last = (row) => row * spec.cols + spec.cols - 1;
  return { masks, wet, mugs: spec.mugs.map((row) => wet[last(row)] && (masks[last(row)] & E) !== 0) };
}

function build(rng, level) {
  const [cols, rows, mugCount, wrong] = SHAPES[level];
  const urn = rng.int(0, rows - 1);
  const mugs = rng.shuffle(Array.from({ length: rows }, (_, row) => row)).slice(0, mugCount).sort((a, b) => a - b);
  const goal = new Array(cols * rows).fill(0);
  const open = (x, y, side) => { goal[y * cols + x] |= side; };
  open(0, urn, W);
  for (const row of mugs) {
    // Each mug's pipe runs along the urn's row, drops in one column, and runs on along its own row.
    const bend = rng.int(0, cols - 1);
    for (let x = 0; x < cols - 1; x++) { const y = x < bend ? urn : row; open(x, y, E); open(x + 1, y, W); }
    for (let y = Math.min(urn, row); y < Math.max(urn, row); y++) { open(bend, y, S); open(bend, y + 1, N); }
    open(cols - 1, row, E);
  }
  const piped = goal.map((mask, i) => (mask && mask !== 15 ? i : -1)).filter((i) => i >= 0);
  const start = goal.map((mask) => mask || turn(rng.pick([N | S, N | E]), rng.int(0, 3)));
  const taps = [];
  for (const i of rng.shuffle(piped).slice(0, wrong).sort((a, b) => (a % cols) - (b % cols) || a - b)) {
    const off = level === 0 ? 1 : rng.int(1, 3);
    start[i] = turn(goal[i], turn(goal[i], off) === goal[i] ? 1 : off);
    let need = 1;
    while (turn(start[i], need) !== goal[i]) need += 1;
    for (let k = 0; k < need; k++) taps.push(i);
  }
  return { level, cols, rows, urn, mugs, start, taps };
}

export default {
  id: "cocoa-pipes",
  category: "brain",
  verb: "Join the cocoa pipe",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["tile", "count"],
  player: ["turns"],
  shared: ["rotA", "rotB", "filled"],

  setup(rng, { level }) {
    let spec = build(rng, level);
    // Every mug starts dry.
    for (let again = 0; again < 40 && flow(spec, []).mugs.some(Boolean); again++) spec = build(rng, level);
    return spec;
  },

  start(spec, cast) {
    return {
      rot: spec.start.map(() => 0), wet: flow(spec, []).wet.filter(Boolean).length, filled: 0,
      members: Array.from({ length: cast }, () => ({ count: 0, turns: 0 })),
      good: [], beat: false,
    };
  },

  step(state, spec, input) {
    state.good = [];
    state.beat = false;
    state.members.forEach((member, j) => {
      const count = input[j]?.count | 0;
      const tile = (input[j]?.tile | 0) - 1;
      if (count === member.count) return;
      // A tap is the counter going up by one; anything else is a stale or broken value.
      const tapped = count === (member.count % 255) + 1;
      member.count = count;
      if (!tapped || tile < 0 || tile >= spec.start.length || state.filled === spec.mugs.length) return;
      state.rot[tile] = (state.rot[tile] + 1) & 3;
      member.turns += 1;
      const now = flow(spec, state.rot);
      const wet = now.wet.filter(Boolean).length;
      if (wet > state.wet) state.good.push(j); else state.beat = true;
      state.wet = wet;
      state.filled = now.mugs.filter(Boolean).length;
    });
  },

  publish(state, out) {
    const pack = (from) => state.rot.slice(from, from + 8).reduce((bits, quarters, i) => bits | (quarters << (i * 2)), 0);
    out.shared.rotA = pack(0);
    out.shared.rotB = pack(8);
    out.shared.filled = state.filled;
    state.members.forEach((member, j) => { out.player[j].turns = Math.min(255, member.turns); });
    for (const j of state.good) out.good(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.filled / spec.mugs.length,

  done: (state, spec) => state.filled === spec.mugs.length,

  perfect(spec, tick, j) {
    const count = Math.max(0, Math.min(spec.taps.length, Math.floor((tick - LEAD) / PACE) + 1));
    if (j > 0 || count === 0) return { act: 0, tile: 0, count: 0 };
    return { act: 0, tile: spec.taps[count - 1] + 1, count };
  },
};
