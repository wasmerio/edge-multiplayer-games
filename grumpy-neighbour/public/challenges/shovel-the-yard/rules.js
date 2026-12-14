// Shovel the Yard: clear every snowy square in one walk; cleared squares turn to ice and block the way.
const LEAD = 12;
const GAP = 8;
const DIRS = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]];
// By level: width, height, trees; level 0 is the trial, a small yard with no trees.
const SIZE = [[3, 2, 0], [4, 3, 1], [4, 4, 3], [5, 5, 4]];

// A walk through the whole grid from its first cell, shuffled by backbiting at the tail.
function snake(rng, w, h) {
  let path = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) path.push(y * w + (y % 2 ? w - 1 - x : x));
  for (let round = 0; round < 40; round++) {
    const tail = path[path.length - 1];
    const tx = tail % w;
    const ty = Math.floor(tail / w);
    const near = DIRS.slice(1).map(([dx, dy]) => [tx + dx, ty + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < w && y < h).map(([x, y]) => path.indexOf(y * w + x)).filter((at) => at >= 0 && at < path.length - 2);
    if (!near.length) continue;
    const at = rng.pick(near);
    path = [...path.slice(0, at + 1), ...path.slice(at + 1).reverse()];
  }
  return path;
}

function enter(state, spec, cell) {
  state.at = cell;
  state.cleared[cell] = true;
  state.count += 1;
  state.best = Math.max(state.best, state.count);
}

function reset(state, spec) {
  state.cleared = Array(spec.w * spec.h).fill(false);
  state.count = 0;
  enter(state, spec, spec.gate);
}

export default {
  id: "shovel-the-yard",
  category: "brain",
  verb: "Shovel every square",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["dir", "n"],
  player: ["at", "count"],
  shared: ["lo", "hi", "best"],

  setup(rng, { level }) {
    const [w, h, trees] = SIZE[level];
    const path = snake(rng, w, h);
    const flipX = rng.int(0, 1);
    const flipY = rng.int(0, 1);
    const place = (cell) => (flipY ? h - 1 - Math.floor(cell / w) : Math.floor(cell / w)) * w + (flipX ? w - 1 - (cell % w) : cell % w);
    const walk = path.slice(0, path.length - trees).map(place);
    const blocked = path.slice(path.length - trees).map(place);
    const kinds = Array(w * h).fill(0);
    for (const cell of blocked) kinds[cell] = level === 3 && rng.int(0, 1) ? 2 : 1;
    const moves = walk.slice(1).map((cell, i) => (cell - walk[i] === w ? 3 : cell - walk[i] === -w ? 1 : cell - walk[i] === 1 ? 2 : 4));
    return { level, w, h, kinds, gate: walk[0], total: walk.length, moves, tag: rng.int(0, 65535) };
  },

  start(spec, cast) {
    const state = { seen: Array(cast).fill(0), at: spec.gate, cleared: [], count: 0, best: 0, good: false, bad: false, beat: false };
    reset(state, spec);
    return state;
  },

  step(state, spec, input) {
    state.good = false;
    state.bad = false;
    state.beat = false;
    input.forEach((member, j) => {
      if (member.tap) { reset(state, spec); state.beat = true; }
      const n = member.n ?? 0;
      if (n === state.seen[j]) return;
      state.seen[j] = n;
      const [dx, dy] = DIRS[member.dir] ?? DIRS[0];
      const x = (state.at % spec.w) + dx;
      const y = Math.floor(state.at / spec.w) + dy;
      if (!dx && !dy) return;
      const cell = y * spec.w + x;
      if (x < 0 || y < 0 || x >= spec.w || y >= spec.h || spec.kinds[cell] || state.cleared[cell]) { state.bad = true; return; }
      enter(state, spec, cell);
      state.good = true;
    });
  },

  publish(state, out) {
    let lo = 0;
    let hi = 0;
    state.cleared.forEach((on, cell) => { if (on) { if (cell < 16) lo |= 1 << cell; else hi |= 1 << (cell - 16); } });
    out.shared.lo = lo;
    out.shared.hi = hi;
    out.shared.best = state.best;
    state.seen.forEach((_, j) => {
      out.player[j].at = state.at;
      out.player[j].count = state.count;
    });
    if (state.good) out.good(0);
    if (state.bad) out.bad(0);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    return state.best >= spec.total ? 1 : (state.best / spec.total) * 0.85;
  },

  done: (state, spec) => state.best >= spec.total,

  perfect(spec, tick, j) {
    if (j) return { act: 0 };
    const k = Math.max(0, Math.min(spec.moves.length, Math.floor((tick - LEAD) / GAP) + 1));
    return k ? { act: 0, dir: spec.moves[k - 1], n: k } : { act: 0 };
  },
};
