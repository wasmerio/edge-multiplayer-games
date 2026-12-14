// Clap the Word: a winter word shows on the sign, the cast claps one clap for each syllable before time runs out.
const LEAD = 20;
const REST = 10;
const MERGE = 6;
// By level; level 0 is the trial: one two-syllable word with a long span.
const WORDS = [1, 3, 3, 3];
const SPANS = [100, 80, 80, 70];
const POOL = [
  ["snow-man", "mit-tens", "can-dle", "win-ter", "tin-sel", "pud-ding", "sleigh-bell", "car-ol"],
  ["snow-man", "mit-tens", "can-dle", "win-ter", "tin-sel", "pud-ding", "sleigh-bell", "car-ol", "sled", "scarf", "frost", "coat"],
  ["gin-ger-bread", "hol-i-day", "cin-na-mon", "can-dy-cane", "pep-per-mint", "mit-tens", "snow-man", "re-in-deer", "choc-o-late"],
  ["san-ta claus", "jin-gle bells", "po-lar bear", "snow-man hat", "mer-ry christ-mas", "gin-ger-bread man", "win-ter won-der-land", "pep-per-mint stick", "wrap-ping pa-per"],
];
const PERIOD = (level) => LEAD + SPANS[level] + REST;

// Which word a challenge tick falls in, and how far into its clapping span (negative before it opens).
export function locate(spec, tick) {
  const index = Math.min(spec.words.length - 1, Math.floor(tick / spec.period));
  const at = tick - spec.words[index].start;
  return { index, at, mode: tick >= spec.total ? 2 : at < 0 ? 0 : at < spec.span ? 1 : 2 };
}

export default {
  id: "clap-the-word",
  category: "voice",
  verb: "Clap the syllables",
  cast: "all",
  sensors: ["level"],
  length: "short",
  timeout: "score",
  signals: ["claps"],
  player: ["count", "points", "last"],
  shared: ["word", "at", "mode"],

  setup(rng, { level }) {
    const words = rng.shuffle([...POOL[level]]).slice(0, WORDS[level]).map((text, i) => ({
      text,
      syl: text.split(/[- ]/).length,
      start: i * PERIOD(level) + LEAD,
    }));
    return { level, words, span: SPANS[level], period: PERIOD(level), total: words.length * PERIOD(level), hyphens: level < 2 };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      total: spec.words.length,
      members: Array.from({ length: cast }, () => ({ prev: null, last: -99, count: 0, closed: 0, sum: 0, result: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.at = locate(spec, tick);
    if (tick >= spec.total) { state.finished = true; return; }
    state.beat = spec.words.some((word) => word.start === tick);
    state.members.forEach((member, j) => {
      const now = input[j]?.claps ?? 0;
      const heard = member.prev !== null && now !== member.prev;
      member.prev = now;
      if ((heard || input[j]?.tap) && tick - member.last >= MERGE) {
        member.last = tick;
        const word = spec.words[member.closed];
        if (word && tick >= word.start && tick < word.start + spec.span) { member.count += 1; state.good.push(j); }
      }
      const word = spec.words[member.closed];
      if (word && tick >= word.start + spec.span) {
        const off = Math.abs(member.count - word.syl);
        const value = off === 0 ? 1 : off === 1 ? 0.3 : 0;
        member.sum += value;
        member.result = off === 0 ? 3 : off === 1 ? 2 : 1;
        if (value < 1) state.bad.push(j);
        member.closed += 1;
        member.count = 0;
      }
    });
  },

  publish(state, out) {
    out.shared.word = state.at.index;
    out.shared.at = Math.max(0, state.at.at);
    out.shared.mode = state.at.mode;
    state.members.forEach((member, j) => {
      out.player[j].count = Math.min(255, member.count);
      out.player[j].points = Math.round((member.sum * 255) / state.total);
      out.player[j].last = member.result;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.sum / spec.words.length));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    for (const word of spec.words) {
      const at = tick - word.start;
      if (at >= 10 && at < 10 + word.syl * 10 && (at - 10) % 10 === 0) return { act: 1 };
    }
    return { act: 0 };
  },
};
