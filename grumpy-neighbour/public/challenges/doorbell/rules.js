// Doorbell: the neighbour knocks a rhythm, the cast knocks it back on the action button.
const LEAD = 15;
const TAIL = 15;
const SLACK = 15;
// By level; level 0 is the trial: one phrase of two slow knocks, with a wide margin.
const PHRASES = [1, 2, 2, 2];
const KNOCKS = [2, 3, 4, 5];
const GAPS = [[20], [10, 20], [10, 15, 20], [8, 12, 16]];
const TOLERANCE = [8, 6, 5, 4];

// Where a challenge tick falls: which phrase, listening or answering, and how far along.
export function locate(spec, tick) {
  let start = 0;
  for (let index = 0; index < spec.phrases.length; index++) {
    const span = spec.phrases[index].span;
    const length = span * 2 + SLACK;
    if (tick < start + length) {
      const at = tick - start;
      return at < span ? { index, mode: 0, cursor: at, span } : { index, mode: 1, cursor: at - span, span };
    }
    start += length;
  }
  return { index: spec.phrases.length, mode: 0, cursor: 0, span: 0 };
}

const startOf = (spec, index) => spec.phrases.slice(0, index).reduce((sum, phrase) => sum + phrase.span * 2 + SLACK, 0);

export default {
  id: "doorbell",
  category: "fingers",
  verb: "Knock it back",
  cast: 1,
  scales: true,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: [],
  player: ["hits", "extra", "mask"],
  shared: ["phrase", "mode", "cursor", "span"],

  setup(rng, { level }) {
    const phrases = [];
    for (let p = 0; p < PHRASES[level]; p++) {
      const knocks = [LEAD];
      for (let i = 1; i < KNOCKS[level]; i++) knocks.push(knocks[i - 1] + rng.pick(GAPS[level]));
      phrases.push({ knocks, span: knocks[knocks.length - 1] + TAIL });
    }
    return { level, tolerance: TOLERANCE[level], phrases, total: phrases.reduce((sum, phrase) => sum + phrase.span * 2 + SLACK, 0) };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      expected: spec.phrases.reduce((sum, phrase) => sum + phrase.knocks.length, 0),
      members: Array.from({ length: cast }, () => ({ hits: 0, extra: 0, phrase: -1, matched: [] })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const at = locate(spec, tick);
    state.at = at;
    if (at.index >= spec.phrases.length) { state.finished = true; return; }
    const knocks = spec.phrases[at.index].knocks;
    if (at.mode === 0) { state.beat = knocks.includes(at.cursor); return; }
    state.members.forEach((member, j) => {
      if (member.phrase !== at.index) { member.phrase = at.index; member.matched = knocks.map(() => false); }
      if (!input[j]?.tap) return;
      let best = -1;
      knocks.forEach((knock, i) => {
        if (member.matched[i] || Math.abs(knock - at.cursor) > spec.tolerance) return;
        if (best < 0 || Math.abs(knock - at.cursor) < Math.abs(knocks[best] - at.cursor)) best = i;
      });
      if (best < 0) { member.extra += 1; state.bad.push(j); return; }
      member.matched[best] = true;
      member.hits += 1;
      state.good.push(j);
    });
  },

  publish(state, out) {
    out.shared.phrase = state.at.index;
    out.shared.mode = state.at.mode;
    out.shared.cursor = state.at.cursor;
    out.shared.span = state.at.span;
    state.members.forEach((member, j) => {
      out.player[j].hits = member.hits;
      out.player[j].extra = Math.min(255, member.extra);
      // Which knocks of this phrase the member has answered, one bit each.
      out.player[j].mask = member.phrase === state.at.index ? member.matched.reduce((bits, hit, i) => bits | (hit ? 1 << i : 0), 0) : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, (member.hits - member.extra * 0.5) / state.expected)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    for (let index = 0; index < spec.phrases.length; index++) {
      const answer = startOf(spec, index) + spec.phrases[index].span;
      if (spec.phrases[index].knocks.some((knock) => tick === answer + knock)) return { act: 1 };
    }
    return { act: 0 };
  },
};
