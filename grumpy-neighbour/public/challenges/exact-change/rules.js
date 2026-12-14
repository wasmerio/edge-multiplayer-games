// Exact Change: every press drops its owner's coin in the hat; the cast reaches each sum exactly, never over.
export const LEAD = 20;
export const SETTLE = 18;
const TAIL = 15;
// By level; level 0 is the practice: one sum, one coin from everybody.
const SUMS = [1, 3, 3, 4];
const WINDOW = [240, 290, 290, 220];
const BEAT = [36, 40, 36, 30];
const FEWEST = [1, 1, 0, 0];
const MOST = [1, 2, 3, 2];
const COINS = [[1, 2, 5], [1, 2, 5], [1, 2, 5], [3, 4, 7]];

// The coin a press of member j drops at moment t of a sum. A lone caroller's coin changes on the beat.
export function coinOf(spec, j, t) {
  const turn = spec.solo ? Math.floor(Math.max(0, t - LEAD) / spec.beat) : j;
  return spec.coins[turn % spec.coins.length];
}

// When a flawless cast presses: a lone caroller twice per beat of the right coin, a group side by side.
function plan(counts, solo, cast, beat) {
  if (!solo) return counts.map((count, j) => Array.from({ length: count }, (_, i) => LEAD + i * 12 + (j % 3) * 4));
  const left = [...counts];
  const presses = [];
  for (let phase = 0; left.some((count) => count > 0); phase++) {
    const from = LEAD + phase * beat;
    for (const part of [0.28, 0.7]) {
      if (left[phase % left.length] > 0) { left[phase % left.length] -= 1; presses.push(from + Math.round(beat * part)); }
    }
  }
  return [presses];
}

export default {
  id: "exact-change",
  category: "brain",
  verb: "Drop the exact sum",
  cast: 3,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["drops"],
  shared: ["sum", "at", "total", "status", "won"],

  setup(rng, { level, cast }) {
    const solo = cast < 2;
    const coins = cast === 2 ? COINS[level].slice(1) : COINS[level];
    const sums = [];
    for (let s = 0; s < SUMS[level]; s++) {
      const counts = Array.from({ length: solo ? coins.length : cast }, () => rng.int(FEWEST[level], MOST[level]));
      if (counts.every((count) => count === 0)) counts[rng.int(0, counts.length - 1)] = 1;
      const target = counts.reduce((sum, count, u) => sum + count * coins[u % coins.length], 0);
      sums.push({ target, plan: plan(counts, solo, cast, BEAT[level]) });
    }
    return { level, solo, coins, beat: BEAT[level], span: WINDOW[level], deadline: WINDOW[level] - 24, sums };
  },

  start(spec, cast) {
    return {
      sum: -1, at: 0, total: 0, status: 0, quiet: 0, tail: 0, won: 0,
      results: spec.sums.map(() => 0),
      drops: new Array(cast).fill(0),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const sum = Math.floor(tick / spec.span);
    if (sum >= spec.sums.length) { state.finished = true; return; }
    const t = tick % spec.span;
    if (sum !== state.sum) Object.assign(state, { sum, total: 0, status: 0, quiet: 0, drops: state.drops.map(() => 0), beat: true });
    state.at = t;
    const target = spec.sums[sum].target;
    if (state.status !== 0) {
      if (sum === spec.sums.length - 1 && ++state.tail > TAIL) state.finished = true;
      return;
    }
    state.drops.forEach((_, j) => {
      if (!input[j]?.tap || state.status !== 0) return;
      state.total += coinOf(spec, j, t);
      state.drops[j] = Math.min(255, state.drops[j] + 1);
      if (state.total > target) { state.status = 2; state.bad.push(j); } else state.good.push(j);
    });
    if (state.status !== 0) return;
    state.quiet = state.total === target ? state.quiet + 1 : 0;
    // Exact counts once the hat has been left alone for a moment, or at the deadline.
    if (state.total === target && (state.quiet >= SETTLE || t >= spec.deadline)) {
      state.status = 1;
      state.results[sum] = 1;
      state.won += 1;
    } else if (t >= spec.deadline) {
      state.status = 3;
      state.results[sum] = (0.5 * state.total) / target;
    }
  },

  publish(state, out) {
    out.shared.sum = Math.max(0, state.sum);
    out.shared.at = state.at;
    out.shared.total = Math.min(65535, state.total);
    out.shared.status = state.status;
    out.shared.won = state.won;
    state.drops.forEach((drops, j) => { out.player[j].drops = drops; });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state) => state.results.reduce((sum, value) => sum + value, 0) / state.results.length,

  done: (state) => state.finished,

  perfect(spec, tick, j) {
    const presses = spec.sums[Math.floor(tick / spec.span)]?.plan[j] ?? [];
    return { act: presses.includes(tick % spec.span) ? 1 : 0 };
  },
};
