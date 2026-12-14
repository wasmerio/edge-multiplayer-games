// Wrong Label: a colour word painted in another colour; the cast taps the mitten of the paint, word after word.
const LEAD = 20;
const GAP = 6;
const REACT = 8;
// By level; level 0 is the practice: two slow words on three mittens.
const WORDS = [2, 7, 8, 9];
const SHOW = [75, 54, 42, 38];
const FRAMED = [0, 0, 0, 3];
// Colours by number: 0 blue, 1 gold, 2 white, 3 pink.
const MITTENS = [[0, 1, 3], [0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3]];

// Where a tick falls: which word, whether it is on the sign, and how long it has been.
export function locate(spec, tick) {
  if (tick < spec.lead) return { index: 0, on: 0, cursor: 0 };
  const index = Math.floor((tick - spec.lead) / spec.step);
  if (index >= spec.words.length) return { index: spec.words.length, on: 0, cursor: 0 };
  const cursor = (tick - spec.lead) % spec.step;
  return { index, on: cursor < spec.show ? 1 : 0, cursor: Math.min(cursor, spec.show) };
}

export default {
  id: "wrong-label",
  category: "brain",
  verb: "Tap the paint's colour",
  cast: "all",
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  // One number per tap: the word it answers (from 1) times eight, plus the mitten (colour number plus one).
  signals: ["pick"],
  player: ["right", "wrong", "last", "pick"],
  shared: ["index", "on", "cursor"],

  setup(rng, { level }) {
    const mittens = MITTENS[level];
    const count = WORDS[level];
    const framed = rng.shuffle(Array.from({ length: count - 1 }, (_, i) => i + 1)).slice(0, FRAMED[level]);
    const words = [];
    for (let i = 0; i < count; i++) {
      // The practice is the same for everyone: BLUE in blue, then GOLD in pink.
      const word = level === 0 ? i : rng.pick(mittens.filter((colour) => colour !== words[i - 1]?.word));
      const paint = level === 0 ? [0, 3][i] : rng.pick(mittens.filter((colour) => colour !== word));
      const boxed = framed.includes(i);
      words.push({ word, paint, framed: boxed, answer: boxed ? word : paint });
    }
    const step = SHOW[level] + GAP;
    return { level, mittens, words, lead: LEAD, show: SHOW[level], step, total: LEAD + count * step };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      members: Array.from({ length: cast }, () => ({ right: 0, wrong: 0, answered: -1, pick: 0, hit: false })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const at = locate(spec, tick);
    state.at = at;
    state.beat = at.on === 1 && at.cursor === 0;
    if (at.index >= spec.words.length) { state.finished = true; return; }
    if (!at.on) return;
    state.members.forEach((member, j) => {
      const sent = input[j]?.pick ?? 0;
      const colour = (sent & 7) - 1;
      // Only the first tap on a word counts, and only a tap made for this word.
      if (member.answered === at.index || sent >> 3 !== at.index + 1 || !spec.mittens.includes(colour)) return;
      member.answered = at.index;
      member.pick = colour + 1;
      member.hit = colour === spec.words[at.index].answer;
      if (member.hit) { member.right += 1; state.good.push(j); } else { member.wrong += 1; state.bad.push(j); }
    });
  },

  publish(state, out) {
    out.shared.index = state.at.index;
    out.shared.on = state.at.on;
    out.shared.cursor = state.at.cursor;
    state.members.forEach((member, j) => {
      const now = member.answered === state.at.index;
      out.player[j].right = member.right;
      out.player[j].wrong = member.wrong;
      // This word's answer: 0 none yet, 1 right, 2 wrong, and the mitten that was tapped.
      out.player[j].last = now ? (member.hit ? 1 : 2) : 0;
      out.player[j].pick = now ? member.pick : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, (member.right - member.wrong * 0.5) / spec.words.length)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    if (tick < spec.lead + REACT) return { act: 0, pick: 0 };
    const index = Math.min(spec.words.length - 1, Math.floor((tick - spec.lead - REACT) / spec.step));
    return { act: 0, pick: (index + 1) * 8 + spec.words[index].answer + 1 };
  },
};
