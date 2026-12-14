// Shoddy Wiring: a tapped bulb flips with its neighbours; the cast lights every bulb in as few taps as it can.
const SHAPES = [[3, 1], [5, 1], [7, 1], [3, 3]];
// By level: the fewest and the most taps the puzzle may need.
const PAR = [[1, 1], [2, 3], [3, 4], [3, 3]];
const LIMIT = [300, 900, 900, 900];
const COLOURS = [0, 1, 2, 3, 4];
const FIRST = 30;
const EVERY = 24;
const GLOW = 20;
// A press on the wire is its number (1 to 24, going round) times ten, plus the bulb (1 to 9).
const PRESS_MAX = 249;

const bits = (set) => { let count = 0; for (let rest = set; rest; rest >>= 1) count += rest & 1; return count; };

// Per bulb, the bulbs its tap flips, one bit each: itself and those beside, above and below it.
function wiring(cols, rows) {
  const masks = [];
  for (let i = 0; i < cols * rows; i++) {
    const x = i % cols;
    const y = (i - x) / cols;
    let mask = 1 << i;
    if (x > 0) mask |= 1 << (i - 1);
    if (x < cols - 1) mask |= 1 << (i + 1);
    if (y > 0) mask |= 1 << (i - cols);
    if (y < rows - 1) mask |= 1 << (i + cols);
    masks.push(mask);
  }
  return masks;
}

// The smallest set of bulbs whose taps light everything, one bit each; -1 when no set does.
export function solve(masks, lit) {
  const full = (1 << masks.length) - 1;
  let best = -1;
  for (let set = 0; set <= full; set++) {
    if (best >= 0 && bits(set) >= bits(best)) continue;
    let after = lit;
    masks.forEach((mask, i) => { if (set & (1 << i)) after ^= mask; });
    if (after === full) best = set;
  }
  return best;
}

const neededOf = (masks, lit) => { const set = solve(masks, lit); return set < 0 ? masks.length : bits(set); };

export default {
  id: "shoddy-wiring",
  category: "brain",
  verb: "Light every bulb",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["press"],
  player: ["taps"],
  shared: ["lit", "needed", "taps", "solved", "last"],

  setup(rng, { level }) {
    const [cols, rows] = SHAPES[level];
    const masks = wiring(cols, rows);
    const full = (1 << masks.length) - 1;
    const colours = masks.map(() => rng.pick(COLOURS));
    let lit = 0;
    // Scrambled from all lit, so it can always be solved; the practice starts all dark.
    for (let tries = 0; level > 0 && tries < 400; tries++) {
      lit = full;
      masks.forEach((mask) => { if (rng.pick([0, 1])) lit ^= mask; });
      const par = neededOf(masks, lit);
      if (par >= PAR[level][0] && par <= PAR[level][1]) break;
    }
    const set = solve(masks, lit);
    const plan = masks.map((_, i) => i).filter((i) => set & (1 << i));
    return { level, cols, rows, masks, colours, lit, par: plan.length, plan, limit: LIMIT[level] };
  },

  start(spec, cast) {
    return {
      lit: spec.lit, needed: spec.par, taps: 0, last: 0, solvedAt: -1, finished: false,
      members: Array.from({ length: cast }, () => ({ press: 0, taps: 0 })),
      good: [], bad: [], beat: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (tick + 1 >= spec.limit) state.finished = true;
    if (state.solvedAt >= 0) { if (tick - state.solvedAt >= GLOW) state.finished = true; return; }
    state.members.forEach((member, j) => {
      const press = input[j]?.press ?? 0;
      if (press === member.press) return;
      member.press = press;
      const bulb = (press % 10) - 1;
      if (press < 10 || press > PRESS_MAX || bulb < 0 || bulb >= spec.masks.length || state.solvedAt >= 0) return;
      state.lit ^= spec.masks[bulb];
      state.taps += 1;
      member.taps += 1;
      state.last = bulb + 1;
      const needed = neededOf(spec.masks, state.lit);
      (needed < state.needed ? state.good : state.bad).push(j);
      state.needed = needed;
      if (needed === 0) { state.solvedAt = tick; state.beat = true; }
    });
  },

  publish(state, out) {
    out.shared.lit = state.lit;
    out.shared.needed = state.needed;
    out.shared.taps = Math.min(65535, state.taps);
    out.shared.solved = state.solvedAt >= 0 ? 1 : 0;
    out.shared.last = state.last;
    state.members.forEach((member, j) => { out.player[j].taps = Math.min(255, member.taps); });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    if (state.needed === 0) return Math.max(0.6, 1 - 0.1 * Math.max(0, state.taps - spec.par));
    return 0.45 * Math.max(0, 1 - state.needed / spec.par);
  },

  done: (state) => state.finished,

  // One cast member taps the plan, a bulb every EVERY ticks; the press stays on the wire until the next.
  perfect(spec, tick, j = 0) {
    if (j > 0 || tick < FIRST) return { act: 0, press: 0 };
    const count = Math.min(spec.plan.length, Math.floor((tick - FIRST) / EVERY) + 1);
    return { act: 0, press: count * 10 + spec.plan[count - 1] + 1 };
  },
};
