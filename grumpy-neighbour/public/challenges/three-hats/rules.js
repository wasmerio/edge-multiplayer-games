// Three Hats: a mince pie hides under a hat, the hats swap places, and the cast taps the hat that hides it.
export const SHOW = 30;
const REVEAL = 30;
// How long after the picking time a guest's late pick still counts.
const GRACE = 8;
// By level; level 0 is the practice: one round of three hats and two slow swaps.
const ROUNDS = [1, 4, 4, 4];
const HATS = [3, 3, 4, 4];
const STEPS = [2, 4, 5, 6];
const PACE = [30, 18, 14, 12];
const WINDOW = [90, 66, 60, 66];
const PIES = [1, 1, 1, 2];

export const count = (mask) => { let n = 0; for (let m = mask; m; m >>= 1) n += m & 1; return n; };
const swap = (mask, [a, b]) => (((mask >> a) & 1) === ((mask >> b) & 1) ? mask : mask ^ ((1 << a) | (1 << b)));
// Where the pies are after so many steps of a round, one bit per place.
export const piesAfter = (round, steps) => round.steps.slice(0, steps).reduce((mask, step) => step.reduce(swap, mask), round.pies);
// What a device sends for a pick: the round it is for, and the hats tapped, one bit each.
export const encode = (round, mask) => (((round % 15) + 1) << 4) | mask;
// The part of a round a tick falls in: 0 the pie is shown, 1 the hats swap, 2 pick, 3 the hats are lifted.
export const phaseOf = (spec, at) => (at < SHOW ? 0 : at < spec.pick ? 1 : at < spec.open ? 2 : 3);

export default {
  id: "three-hats",
  category: "brain",
  verb: "Find the pie",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick"],
  player: ["pick", "won"],
  shared: ["round", "at"],

  setup(rng, { level }) {
    const hats = HATS[level];
    const places = Array.from({ length: hats }, (_, k) => k);
    const rounds = [];
    for (let r = 0; r < ROUNDS[level]; r++) {
      const pies = rng.shuffle(places).slice(0, PIES[level]).reduce((mask, k) => mask | (1 << k), 0);
      const steps = [];
      let mask = pies;
      for (let s = 0; s < STEPS[level]; s++) {
        const order = rng.shuffle(places);
        // The first swap always moves a pie, so there is something to follow.
        const pair = s === 0 ? [order.find((k) => (mask >> k) & 1), order.find((k) => !((mask >> k) & 1))] : [order[0], order[1]];
        const rest = order.filter((k) => !pair.includes(k));
        const step = level >= 2 && rest.length >= 2 && rng.next() < 0.5 ? [pair, [rest[0], rest[1]]] : [pair];
        steps.push(step);
        mask = step.reduce(swap, mask);
      }
      rounds.push({ pies, steps, answer: mask });
    }
    const pick = SHOW + STEPS[level] * PACE[level];
    const open = pick + WINDOW[level];
    return { level, hats, pies: PIES[level], pace: PACE[level], pick, open, span: open + REVEAL, rounds, total: (open + REVEAL) * rounds.length };
  },

  start(spec, cast) {
    return { round: 0, at: 0, members: Array.from({ length: cast }, () => ({ pick: 0, won: 0 })), good: [], bad: [], beat: false, finished: false };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (tick >= spec.total) { state.finished = true; return; }
    const round = Math.floor(tick / spec.span);
    const at = tick % spec.span;
    state.round = round;
    state.at = at;
    state.beat = at >= SHOW && at < spec.pick && (at - SHOW) % spec.pace === 0;
    const listening = at >= spec.pick && at < spec.open + GRACE;
    state.members.forEach((member, j) => {
      if (at === 0) member.pick = 0;
      const sent = input[j]?.pick ?? 0;
      const mask = sent & 15;
      if (listening && sent >> 4 === round + 1 && mask > 0 && mask < 1 << spec.hats && count(mask) <= spec.pies) member.pick = mask;
      if (at !== spec.open + GRACE) return;
      if (member.pick === spec.rounds[round].answer) { member.won |= 1 << round; state.good.push(j); } else state.bad.push(j);
    });
    state.finished = tick >= spec.total - 1;
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.at = state.at;
    state.members.forEach((member, j) => {
      out.player[j].pick = member.pick;
      out.player[j].won = member.won;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => count(member.won) / spec.rounds.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const round = Math.floor(tick / spec.span);
    const at = tick % spec.span;
    if (round >= spec.rounds.length || at < spec.pick || at >= spec.open) return { act: 0, pick: 0 };
    return { act: 0, pick: encode(round, spec.rounds[round].answer) };
  },
};
