// Finger Tangle: six pads in a row, two or three light up, hold exactly those for a second to tie each bow.
export const PADS = 6;
export const HOLD = 30;
// By level; level 0 is the practice: one bow of two neighbouring pads.
const BOWS = [1, 4, 4, 5];
const SPAN = [150, 105, 105, 90];
const ALL = (1 << PADS) - 1;

const bits = (mask) => Array.from({ length: PADS }, (_, i) => i).filter((i) => mask & (1 << i));
const maskOf = (pads) => pads.reduce((mask, i) => mask | (1 << i), 0);
const bothHands = (mask) => (mask & 7) !== 0 && (mask & 56) !== 0;

// A fresh set of pads: wide sets reach across both hands.
function draw(rng, count, wide, last) {
  for (let tries = 0; tries < 40; tries++) {
    const mask = maskOf(rng.shuffle([0, 1, 2, 3, 4, 5]).slice(0, count));
    if (mask !== last && (!wide || bothHands(mask))) return mask;
  }
  return last === 9 ? 18 : 9;
}

// The same set with one pad moved: the others stay held.
function shift(rng, mask) {
  const off = rng.pick(bits(mask));
  const on = rng.pick(bits(ALL & ~mask));
  return (mask & ~(1 << off)) | (1 << on);
}

export const bowAt = (spec, tick) => Math.min(spec.bows.length - 1, Math.floor(tick / spec.span));

export default {
  id: "finger-tangle",
  category: "fingers",
  verb: "Hold the lit pads",
  cast: 1,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: ["pads"],
  player: ["held", "prog", "tied"],
  shared: ["bow", "at"],

  setup(rng, { level }) {
    const bows = [];
    if (level === 0) {
      const first = rng.pick([0, 1, 3, 4]);
      bows.push(maskOf([first, first + 1]));
    }
    while (bows.length < BOWS[level]) {
      const last = bows[bows.length - 1] ?? 0;
      if (level === 3 && bows.length % 2 === 1) bows.push(shift(rng, last));
      else bows.push(draw(rng, level === 1 ? 2 : level === 2 ? rng.pick([2, 3, 3]) : 3, level === 3, last));
    }
    return { level, bows, span: SPAN[level], total: bows.length * SPAN[level] };
  },

  start(spec, cast) {
    return {
      bow: 0, at: 0, finished: false, beat: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ held: 0, prog: 0, tied: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (tick >= spec.total) { state.finished = true; return; }
    const bow = bowAt(spec, tick);
    const fresh = bow !== state.bow;
    state.beat = fresh || tick === 0;
    state.members.forEach((member, j) => {
      if (fresh) {
        if (!(member.tied & (1 << state.bow))) state.bad.push(j);
        member.prog = 0;
      }
      member.held = (input[j]?.pads ?? 0) & ALL;
      if (member.tied & (1 << bow)) return;
      if (member.held !== spec.bows[bow]) { member.prog = Math.max(0, member.prog - 1); return; }
      member.prog += 1;
      if (member.prog >= HOLD) { member.tied |= 1 << bow; state.good.push(j); }
    });
    state.bow = bow;
    state.at = tick;
    if (state.members.every((member) => member.tied === (1 << spec.bows.length) - 1)) state.finished = true;
  },

  publish(state, out) {
    out.shared.bow = state.bow;
    out.shared.at = state.at;
    state.members.forEach((member, j) => {
      out.player[j].held = member.held;
      out.player[j].prog = Math.min(HOLD, member.prog);
      out.player[j].tied = member.tied;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => bits(member.tied).length / spec.bows.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    return { act: 0, pads: tick < spec.total ? spec.bows[bowAt(spec, tick)] : 0 };
  },
};
