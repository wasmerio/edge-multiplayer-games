// Snap Socks: socks drop onto the washing line; press when two of them match, hands off when none do.
const LEAD = 10;
const GRACE = 4;
const REACT = 9;
// By level; level 0 is the practice: four slow pairs, two identical and two plainly different.
const PAIRS = [4, 10, 12, 14];
const SHOW = [42, 46, 38, 40];
const GAP = [12, 14, 12, 10];
// A kind is pattern * 2 + one extra mark; the low levels use no extra marks.
const KINDS = [[0, 2, 4], [0, 2, 4], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]];

// Where a challenge tick falls: which hanging, how far along, and whether a press still counts for it.
export function locate(spec, tick) {
  const t = tick - LEAD;
  if (t < 0) return { index: -1, cursor: 0, open: false };
  const index = Math.floor(t / spec.period);
  if (index >= spec.pairs.length) return { index: spec.pairs.length, cursor: 0, open: false };
  const cursor = t - index * spec.period;
  return { index, cursor, open: cursor < spec.show + GRACE };
}

export default {
  id: "snap-socks",
  category: "brain",
  verb: "Snap the matching socks",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["hits", "wrong", "mark"],
  shared: ["pair", "cursor"],

  setup(rng, { level }) {
    const count = PAIRS[level];
    const hang = level === 3 ? 3 : 2;
    const pairs = rng.shuffle(Array.from({ length: count }, (_, i) => i < count / 2)).map((match) => {
      const [a, b, c] = rng.shuffle(KINDS[level]);
      let socks = [a, b];
      if (match) socks = hang === 3 ? rng.shuffle([a, a, b]) : [a, a];
      else if (hang === 3) socks = [a, b, c];
      else if (level === 2 && rng.next() < 0.5) socks = [a, a ^ 1];
      return { socks, match: match ? 1 : 0, colour: rng.int(0, 7) };
    });
    const period = SHOW[level] + GAP[level];
    return { level, show: SHOW[level], period, pairs, matches: count / 2, total: LEAD + count * period };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      matches: spec.matches,
      // mark: 0 untouched, 1 snapped a match, 2 pressed on a mismatch, 3 let a match go.
      members: Array.from({ length: cast }, () => ({ hits: 0, wrong: 0, pair: -1, mark: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const at = locate(spec, tick);
    state.at = at;
    if (at.index >= spec.pairs.length) { state.finished = true; return; }
    if (at.index < 0) return;
    const pair = spec.pairs[at.index];
    state.beat = at.cursor === 0;
    state.members.forEach((member, j) => {
      if (member.pair !== at.index) { member.pair = at.index; member.mark = 0; }
      if (!at.open) { if (pair.match && member.mark === 0) member.mark = 3; return; }
      if (member.mark !== 0 || !input[j]?.tap) return;
      if (pair.match) { member.hits += 1; member.mark = 1; state.good.push(j); }
      else { member.wrong += 1; member.mark = 2; state.bad.push(j); }
    });
  },

  publish(state, out) {
    out.shared.pair = state.at.index + 1;
    out.shared.cursor = state.at.cursor;
    state.members.forEach((member, j) => {
      out.player[j].hits = member.hits;
      out.player[j].wrong = member.wrong;
      out.player[j].mark = member.mark;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, (member.hits - member.wrong) / Math.round(state.matches * 0.8))));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = locate(spec, tick);
    const match = at.index >= 0 && at.index < spec.pairs.length && spec.pairs[at.index].match === 1;
    return { act: match && at.cursor === REACT ? 1 : 0 };
  },
};
