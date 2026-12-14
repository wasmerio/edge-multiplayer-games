// Heavy Parcel: scales weigh parcels two at a time; the cast picks the parcel the question asks for.
export const SHAPES = ["SACK", "BOX", "DRUM", "JAR"];
export const ASKS = ["HEAVIEST", "LIGHTEST", "SECOND HEAVIEST"];
// By level; level 0 is the practice: one scale, two parcels, the heaviest.
const ROUNDS = [1, 4, 4, 3];
const SPAN = [200, 110, 110, 145];
const PARCELS = [[2], [3, 3, 3, 3], [3, 3, 4, 4], [4, 4, 4]];
const QUESTIONS = [[0], [0], [0, 1], [0, 1, 2]];
const THINK = 30;
const REVEAL = 25;

// A pick on the wire names its round, so a late tap never answers the next question.
export const code = (round, shape) => (round + 1) * 8 + shape;

function build(rng, level, index) {
  const order = rng.shuffle([0, 1, 2, 3]).slice(0, PARCELS[level][index]);
  // Each scale weighs two neighbours in the order: together they settle it.
  const scales = rng.shuffle(order.slice(1).map((light, i) => {
    const heavy = order[i];
    return rng.int(0, 1) ? { left: heavy, right: light, down: 0 } : { left: light, right: heavy, down: 1 };
  }));
  // The first real question is always the heaviest; the harder ones follow.
  const ask = index === 0 ? 0 : rng.pick(QUESTIONS[level]);
  const answer = [order[0], order[order.length - 1], order[1]][ask];
  return { shapes: [...order].sort((a, b) => a - b), scales, ask, answer, sway: rng.int(0, 999) };
}

export default {
  id: "heavy-parcel",
  category: "brain",
  verb: "Pick the right parcel",
  cast: 1,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: ["pick"],
  player: ["pick", "ok", "right"],
  shared: ["round", "left"],

  setup(rng, { level }) {
    const rounds = Array.from({ length: ROUNDS[level] }, (_, index) => build(rng, level, index));
    return { level, span: SPAN[level], rounds };
  },

  start(spec, cast) {
    return {
      round: 0, left: spec.span, finished: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ round: -1, pick: 0, ok: 0, right: 0, at: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const index = Math.floor(tick / spec.span);
    if (index >= spec.rounds.length) { state.finished = true; return; }
    state.round = index;
    state.left = spec.span - (tick % spec.span);
    const round = spec.rounds[index];
    state.members.forEach((member, j) => {
      if (member.round !== index) Object.assign(member, { round: index, pick: 0, ok: 0 });
      if (member.pick) return;
      const sent = input[j]?.pick ?? 0;
      const shape = sent & 7;
      if (sent >> 3 !== index + 1 || !round.shapes.includes(shape)) return;
      member.pick = shape + 1;
      member.at = tick;
      if (shape === round.answer) { member.ok = 1; member.right += 1; state.good.push(j); }
      else { member.ok = 2; state.bad.push(j); }
    });
    // The last answer stays on the board for a moment, then the round is over.
    if (index === spec.rounds.length - 1 && state.members.every((member) => member.pick && tick - member.at >= REVEAL)) state.finished = true;
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.left = state.left;
    state.members.forEach((member, j) => {
      out.player[j].pick = member.pick;
      out.player[j].ok = member.ok;
      out.player[j].right = member.right;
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
    const index = Math.floor(tick / spec.span);
    if (index >= spec.rounds.length || tick % spec.span < THINK) return { act: 0, pick: 0 };
    return { act: 0, pick: code(index, spec.rounds[index].answer) };
  },
};
