// Wish List: type the neighbour's wish list before the time is up. The keyboard gives how far the list is typed.
const SHORT = ["snow", "sled", "star", "bell", "gift", "tree", "cocoa", "holly", "carol", "elves"];
const MEDIUM = ["tinsel", "candle", "sleigh", "ribbon", "mittens", "chimney", "pudding", "present"];
const LONG = ["reindeer", "stocking", "snowflake", "mistletoe", "nutcracker", "gingerbread"];
// By level, the words of the list; level 0 is the trial: one short word.
const LISTS = [[SHORT], [SHORT, SHORT, MEDIUM], [SHORT, MEDIUM, MEDIUM, LONG], [MEDIUM, MEDIUM, LONG, LONG, SHORT]];
const TICKS_PER_KEY = 4;

export default {
  id: "wishlist",
  category: "fingers",
  verb: "Type the wish list",
  cast: 1,
  scales: true,
  sensors: ["text"],
  length: "short",
  timeout: "score",
  signals: ["typed"],
  player: ["typed"],
  shared: ["total"],

  setup(rng, { level }) {
    const words = [];
    for (const pool of LISTS[level]) {
      const fresh = pool.filter((word) => !words.includes(word));
      words.push(rng.pick(fresh));
    }
    const text = words.join(" ");
    return { level, text, total: text.length };
  },

  start(spec, cast) {
    return { spec, members: Array.from({ length: cast }, () => ({ typed: 0 })), good: [], finished: false };
  },

  step(state, spec, input) {
    state.good = [];
    state.members.forEach((member, j) => {
      const typed = Math.min(spec.total, input[j]?.typed || 0);
      if (typed <= member.typed) return;
      // A finished word answers back.
      for (let at = member.typed + 1; at <= typed; at++) {
        if (at === spec.total || spec.text[at] === " ") { state.good.push(j); break; }
      }
      member.typed = typed;
    });
    state.finished = state.members.every((member) => member.typed >= spec.total);
  },

  publish(state, out) {
    out.shared.total = state.spec.total;
    state.members.forEach((member, j) => { out.player[j].typed = member.typed; });
    for (const j of state.good) out.good(j);
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + member.typed / spec.total, 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect: (spec, tick) => ({ typed: Math.min(spec.total, Math.floor(tick / TICKS_PER_KEY)) }),
};
