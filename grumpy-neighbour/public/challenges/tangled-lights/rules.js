// Tangled Lights: follow the star bulb's cord down to its plug and tap that plug, round after round.
const WATCH = 20;
// By level; level 0 is the trial: three cords, two crossings, one long round.
const CORDS = [3, 3, 4, 5];
const LAYERS = [2, 3, 5, 7];
const ROUNDS = [1, 4, 5, 6];
const LENGTH = [110, 150, 140, 130];

// One layer of crossings: neighbour swaps that do not share a cord.
function layer(rng, cords, wide) {
  const swaps = [];
  const want = wide && cords >= 4 ? 2 : 1;
  const tries = rng.shuffle(Array.from({ length: cords - 1 }, (_, i) => i));
  for (const at of tries) {
    if (swaps.length >= want) break;
    if (swaps.every((other) => Math.abs(other - at) > 1)) swaps.push(at);
  }
  return swaps;
}

function round(rng, level) {
  const cords = CORDS[level];
  const layers = Array.from({ length: LAYERS[level] }, (_, i) => layer(rng, cords, level >= 2 && i % 2 === 1));
  // top[p] is the bulb the cord from plug p ends at.
  const top = Array.from({ length: cords }, (_, p) => p);
  for (const swaps of layers) for (const at of swaps) {
    const a = top.indexOf(at);
    const b = top.indexOf(at + 1);
    top[a] = at + 1;
    top[b] = at;
  }
  const star = rng.int(0, cords - 1);
  return { layers, star, answer: top.indexOf(star), wobble: Array.from({ length: cords }, () => rng.int(0, 628)) };
}

export const roundAt = (spec, tick) => {
  const index = Math.floor(tick / spec.length);
  return { index, within: tick - index * spec.length };
};

export default {
  id: "tangled-lights",
  category: "brain",
  verb: "Find the right plug",
  cast: 1,
  scales: true,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["plug"],
  player: ["right", "tapped", "result"],
  shared: ["round", "within"],

  setup(rng, { level }) {
    const rounds = Array.from({ length: ROUNDS[level] }, () => round(rng, level));
    return { level, cords: CORDS[level], length: LENGTH[level], rounds };
  },

  start(spec, cast) {
    return {
      spec, at: { index: 0, within: 0 }, good: [], bad: [], finished: false,
      members: Array.from({ length: cast }, () => ({ right: 0, tapped: 0, result: 0, round: -1 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const at = roundAt(spec, tick);
    state.at = at;
    if (at.index >= spec.rounds.length) { state.finished = true; return; }
    state.members.forEach((member, j) => {
      if (member.round !== at.index) { member.round = at.index; member.tapped = 0; member.result = 0; }
      const plug = input[j]?.plug || 0;
      if (member.result || at.within < WATCH || plug < 1 || plug > spec.cords) return;
      member.tapped = plug;
      member.result = plug - 1 === spec.rounds[at.index].answer ? 1 : 2;
      if (member.result === 1) { member.right += 1; state.good.push(j); } else state.bad.push(j);
    });
  },

  publish(state, out) {
    out.shared.round = Math.min(state.at.index, state.spec.rounds.length - 1);
    out.shared.within = state.at.within;
    state.members.forEach((member, j) => {
      out.player[j].right = member.right;
      out.player[j].tapped = member.tapped;
      out.player[j].result = member.result;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => member.right / spec.rounds.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = roundAt(spec, tick);
    const found = spec.rounds[at.index];
    if (!found || at.within < WATCH + 30) return { act: 0, plug: 0 };
    return { act: 0, plug: found.answer + 1 };
  },
};
