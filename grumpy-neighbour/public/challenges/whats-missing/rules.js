// What's Missing: gifts lie under the tree, the lights flicker, one is gone. The cast picks it out among look-alikes.
const FLICKER = 12;
const REVEAL = 24;
const THINK = 6;
// By level; level 0 is the trial: three gifts, one round, two pictures to choose from.
const GIFTS = [3, 5, 7, 9];
const ROUNDS = [1, 3, 4, 4];
const GONE = [1, 1, 1, 2];
const OPTIONS = [2, 3, 4, 6];
const LOOK = [90, 90, 75, 75];
const ANSWER = [90, 90, 90, 105];
// A gift is one number: wrap colour * 9 + ribbon colour * 3 + shape.
const KINDS = 45;
const SIGNALS = ["pick", "pick2"];

const differs = (a, b) => (Math.floor(a / 9) !== Math.floor(b / 9)) + (Math.floor(a / 3) % 3 !== Math.floor(b / 3) % 3) + (a % 3 !== b % 3);
// What the device sends for an option of a round: never 0, and never valid in another round.
export const codeOf = (round, option) => 1 + round * 8 + option;

// Where a challenge tick falls. mode: 0 look, 1 flicker, 2 answer, 3 reveal.
export function locate(spec, tick) {
  const whole = spec.look + FLICKER + spec.answer + REVEAL;
  const round = Math.floor(tick / whole);
  if (round >= spec.rounds.length) return { round, mode: 3, cursor: 0, span: 1 };
  const at = tick % whole;
  if (at < spec.look) return { round, mode: 0, cursor: at, span: spec.look };
  if (at < spec.look + FLICKER) return { round, mode: 1, cursor: at - spec.look, span: FLICKER };
  if (at < spec.look + FLICKER + spec.answer) return { round, mode: 2, cursor: at - spec.look - FLICKER, span: spec.answer };
  return { round, mode: 3, cursor: at - spec.look - FLICKER - spec.answer, span: REVEAL };
}

export default {
  id: "whats-missing",
  category: "brain",
  verb: "Spot the missing gift",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: SIGNALS,
  player: ["right", "mask"],
  shared: ["round", "mode", "cursor", "span"],

  setup(rng, { level }) {
    const rounds = [];
    for (let r = 0; r < ROUNDS[level]; r++) {
      const kinds = rng.shuffle(Array.from({ length: KINDS }, (_, kind) => kind));
      const gifts = kinds.slice(0, GIFTS[level]);
      const gone = rng.shuffle(gifts.map((_, slot) => slot)).slice(0, GONE[level]).sort((a, b) => a - b);
      const taken = gone.map((slot) => gifts[slot]);
      const near = (kind) => Math.min(...taken.map((each) => differs(each, kind)));
      // From level 2 the look-alikes differ from the taken gift in as little as possible.
      const spare = kinds.slice(GIFTS[level]);
      if (level >= 2) spare.sort((a, b) => near(a) - near(b));
      const options = rng.shuffle([...taken, ...spare.slice(0, OPTIONS[level] - taken.length)]);
      const left = gifts.map((_, slot) => (gone.includes(slot) ? -1 : slot));
      // At level 3 the gifts that stay change places.
      const after = level >= 3 ? rng.shuffle(left.filter((slot) => slot >= 0)) : left;
      rounds.push({ gifts, gone, options, answers: taken.map((kind) => options.indexOf(kind)), after });
    }
    return { level, look: LOOK[level], answer: ANSWER[level], rounds, total: ROUNDS[level] * GONE[level] };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      members: Array.from({ length: cast }, () => ({ right: 0, round: -1, picks: [] })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const at = locate(spec, tick);
    state.at = at;
    state.beat = at.mode === 1 && at.cursor === 0;
    if (at.round >= spec.rounds.length) { state.finished = true; return; }
    const round = spec.rounds[at.round];
    state.members.forEach((member, j) => {
      if (member.round !== at.round) { member.round = at.round; member.picks = []; }
      if (at.mode !== 2) return;
      for (const name of SIGNALS) {
        // The first pictures tapped are latched: one for each gift that is gone.
        const option = (input[j]?.[name] || 0) - codeOf(at.round, 0);
        if (option < 0 || option >= round.options.length || member.picks.includes(option) || member.picks.length >= round.answers.length) continue;
        member.picks.push(option);
        if (round.answers.includes(option)) { member.right += 1; state.good.push(j); } else state.bad.push(j);
      }
    });
  },

  publish(state, out) {
    out.shared.round = Math.min(state.at.round, 255);
    out.shared.mode = state.at.mode;
    out.shared.cursor = state.at.cursor;
    out.shared.span = state.at.span;
    state.members.forEach((member, j) => {
      out.player[j].right = member.right;
      // The pictures this member tapped in this round, one bit each.
      out.player[j].mask = member.round === state.at.round ? member.picks.reduce((bits, option) => bits | (1 << option), 0) : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + member.right / spec.total, 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = locate(spec, tick);
    if (at.round >= spec.rounds.length || at.mode !== 2 || at.cursor < THINK) return { act: 0 };
    const [first, second] = spec.rounds[at.round].answers;
    return { act: 0, pick: codeOf(at.round, first), pick2: second === undefined ? 0 : codeOf(at.round, second) };
  },
};
