// Hunt the Key: the seeker slides a lantern along the lane and digs; only the guide sees how warm the spot is.
const SPEED = 4;
const FREEZE = 60;
const REST = 14;
const START = 8;
// By level; level 0 is the practice: one key in a wide spot.
const KEYS = [1, 2, 3, 4];
const RADIUS = [16, 14, 11, 9];
const STEP = [0, 0, 51, 51];

// How warm the lantern's spot is, 0 to 255: the nearest hidden key decides.
function warmth(state, spec) {
  const near = Math.min(255, ...spec.keys.filter((_, i) => !state.found[i]).map((key) => Math.abs(key - state.lantern)));
  const warm = Math.max(0, 255 - near * 2);
  if (!spec.step) return warm;
  return near <= spec.radius ? 255 : Math.min(255 - spec.step, Math.floor(warm / spec.step) * spec.step);
}

export default {
  id: "hunt-the-key",
  category: "brain",
  verb: "Find the hidden key",
  cast: 2,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pos"],
  player: [],
  shared: ["lantern", "found", "frozen", "spare", "warm", "lit"],

  setup(rng, { level }) {
    const flip = rng.int(0, 1) === 1;
    const side = (value) => (flip ? 255 - value : value);
    const radius = RADIUS[level];
    const lo = level ? 50 : 150;
    const width = ((level ? 240 : 225) - lo) / KEYS[level];
    const keys = [];
    for (let i = 0; i < KEYS[level]; i++) {
      keys.push(side(rng.int(Math.ceil(lo + width * i + radius + 6), Math.floor(lo + width * (i + 1) - radius - 6))));
    }
    // When a flawless seeker digs each key: the slide there, then a short rest.
    let at = 0;
    let from = side(START);
    const digs = keys.map((key) => { at += Math.ceil(Math.abs(key - from) / SPEED) + REST; from = key; return at; });
    return { level, start: side(START), radius, keys, digs, step: STEP[level], line: STEP[level] ? 255 : 255 - radius * 2, total: level ? 900 : 245 };
  },

  start(spec, cast) {
    const state = {
      lantern: spec.start, found: spec.keys.map(() => false), frozen: 0, spare: spec.keys.length * 2,
      // The gauge shows on a slow beat when the seeker reads it alone, and at the hardest level.
      period: spec.level === 0 ? 0 : cast === 1 ? 45 : spec.level === 3 ? 30 : 0,
      warm: 0, lit: true, good: false, bad: false, beat: false, finished: false,
    };
    state.warm = warmth(state, spec);
    return state;
  },

  step(state, spec, input, tick) {
    state.good = false;
    state.bad = false;
    const seeker = input[0] ?? {};
    // Position 0 means no word from the seeker: the lantern stays.
    if (seeker.pos > 0) state.lantern += Math.max(-SPEED, Math.min(SPEED, seeker.pos - state.lantern));
    if (state.frozen > 0) state.frozen -= 1;
    else if (seeker.tap && !state.finished) {
      const hit = spec.keys.findIndex((key, i) => !state.found[i] && Math.abs(key - state.lantern) <= spec.radius);
      if (hit >= 0) { state.found[hit] = true; state.good = true; }
      else { state.bad = true; state.frozen = FREEZE; state.spare -= 1; }
    }
    state.warm = warmth(state, spec);
    state.lit = !state.period || tick % state.period < state.period / 3;
    state.beat = state.period > 0 && tick % state.period === 0;
    if (state.found.every(Boolean) || state.spare <= 0 || tick + 1 >= spec.total) state.finished = true;
  },

  publish(state, out) {
    out.shared.lantern = state.lantern;
    out.shared.found = state.found.reduce((bits, hit, i) => bits | (hit ? 1 << i : 0), 0);
    out.shared.frozen = state.frozen;
    out.shared.spare = state.spare;
    out.shared.warm = state.warm;
    out.shared.lit = state.lit ? 1 : 0;
    if (state.good) out.good(0);
    if (state.bad) out.bad(0);
    if (state.beat) out.beat();
  },

  score: (state) => state.found.filter(Boolean).length / state.found.length,

  done: (state) => state.finished,

  perfect(spec, tick, j) {
    if (j > 0) return { act: 0, pos: 0 };
    let k = spec.digs.findIndex((at) => tick <= at + 5);
    if (k < 0) k = spec.keys.length - 1;
    return { act: tick === spec.digs[k] ? 1 : 0, pos: Math.max(1, spec.keys[k]) };
  },
};
