// Snowflake Fold: a folded paper shows its cuts on one half; cut the mirror image on the blank half.
const SIZE = [3, 3, 4, 4];
const CUTS = [2, 3, 5, 6];
const FLAKES = [1, 3, 3, 4];
const SPAN = [240, 300, 300, 225];
const FOLDS = [["side"], ["side"], ["side", "top"], ["side", "top"]];
const GRACE = 10;
const SET_AT = 20;

// The blank-half cell that mirrors a cell of the shown half.
export const mirror = (fold, size, cell) => {
  const r = Math.floor(cell / size);
  const c = cell % size;
  return fold === "side" ? r * size + (size - 1 - c) : (size - 1 - r) * size + c;
};

const bits = (mask) => { let n = 0; for (let m = mask; m; m &= m - 1) n++; return n; };

export default {
  id: "snowflake-fold",
  category: "brain",
  verb: "Cut the mirror half",
  cast: 1,
  scales: true,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["lo", "hi"],
  player: ["lo", "hi", "solved"],
  shared: ["flake", "left"],

  setup(rng, { level }) {
    const size = SIZE[level];
    const flakes = [];
    for (let f = 0; f < FLAKES[level]; f++) {
      const fold = rng.pick(FOLDS[level]);
      const picked = rng.shuffle(Array.from({ length: size * size }, (_, i) => i)).slice(0, CUTS[level]);
      const shown = picked.reduce((mask, cell) => mask | (1 << cell), 0);
      const target = picked.reduce((mask, cell) => mask | (1 << mirror(fold, size, cell)), 0);
      flakes.push({ fold, shown, target });
    }
    return { level, size, span: SPAN[level], hints: level === 0, flakes, total: flakes.length * SPAN[level] };
  },

  start(spec, cast) {
    return {
      spec, at: 0, left: spec.span, good: [], finished: false,
      members: Array.from({ length: cast }, () => ({ mask: 0, solved: 0, credit: spec.flakes.map(() => 0) })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    if (tick >= spec.total - 1) state.finished = true;
    state.at = Math.min(spec.flakes.length - 1, Math.floor(tick / spec.span));
    const into = tick - state.at * spec.span;
    state.left = spec.span - into;
    const target = spec.flakes[state.at].target;
    const cells = (1 << (spec.size * spec.size)) - 1;
    state.members.forEach((member, j) => {
      member.mask = ((input[j]?.lo || 0) | ((input[j]?.hi || 0) << 8)) & cells;
      if (into < GRACE || (member.solved >> state.at) & 1) return;
      if (member.mask === target) {
        member.solved |= 1 << state.at;
        member.credit[state.at] = 1;
        state.good.push(j);
        return;
      }
      const right = bits(member.mask & target);
      const wrong = bits(member.mask & ~target);
      member.credit[state.at] = Math.max(0, (right - wrong) / bits(target));
    });
    if (spec.level === 0 && state.members.every((member) => member.solved)) state.finished = true;
  },

  publish(state, out) {
    out.shared.flake = state.at;
    out.shared.left = state.left;
    state.members.forEach((member, j) => {
      out.player[j].lo = member.mask & 255;
      out.player[j].hi = member.mask >> 8;
      out.player[j].solved = member.solved;
    });
    for (const j of state.good) out.good(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => member.credit.reduce((sum, value) => sum + value, 0) / spec.flakes.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const f = Math.floor(tick / spec.span);
    if (f < 0 || f >= spec.flakes.length || tick - f * spec.span < SET_AT) return { act: 0, lo: 0, hi: 0 };
    const target = spec.flakes[f].target;
    return { act: 0, lo: target & 255, hi: target >> 8 };
  },
};
