// Sing the Vowels: a gift label is spelled in order, consonants typed and each vowel sung as one short LAA.
const SHORT = ["sled", "star", "bell", "gift", "snow", "drum", "frost", "plum", "clock", "sock", "hat", "plan"];
const DOUBLE = ["tree", "moon", "book", "snail", "toast", "bees", "sleigh", "boots"];
const LONG = ["candle", "ribbon", "mitten", "tinsel", "pudding", "reindeer", "blanket", "lantern"];
// By level: where each word comes from; level 0 is the trial: one short word.
const POOLS = [[SHORT], [SHORT, SHORT], [SHORT, DOUBLE, LONG], [LONG, DOUBLE, SHORT, LONG]];
const LEAD = 30;
// Ticks a flawless player spends on a key and on a LAA, by level, and how much slower the clock lets a player be.
const KEY = [12, 10, 9, 8];
const SING = [16, 14, 12, 12];
const ROOM = [2.2, 1.9, 1.7, 1.5];
const COOL = 6;
const isVowel = (char) => "aeiou".includes(char);
// An event of the device counters: a rise of one or two since the last tick.
const rose = (now, before) => now - before >= 1 && now - before <= 2;

export default {
  id: "sing-the-vowels",
  category: "fingers",
  verb: "Type and sing",
  cast: 1,
  scales: true,
  sensors: ["text", "level"],
  length: "medium",
  timeout: "score",
  signals: ["typed", "sung", "loud"],
  player: ["pos", "loud"],
  shared: ["cursor"],

  setup(rng, { level }) {
    const words = [];
    for (const pool of POOLS[level]) words.push(rng.pick(pool.filter((word) => !words.includes(word))));
    const letters = words.join("");
    let at = LEAD;
    const times = [...letters].map((char) => {
      const start = at;
      at += isVowel(char) ? SING[level] : KEY[level];
      return start;
    });
    return { level, words, letters, times, total: letters.length, clock: LEAD + Math.ceil((at - LEAD) * ROOM[level]), consonants: [...letters].filter((char) => !isVowel(char)).join("") };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, finished: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ pos: 0, typed: 0, sung: 0, keys: 0, cool: 0, loud: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.members.forEach((member, j) => {
      const now = input[j] || {};
      const typed = now.typed || 0;
      const sung = now.sung || 0;
      if (rose(typed, member.typed)) member.keys += 1;
      let event = rose(sung, member.sung) || Boolean(now.tap);
      member.typed = typed;
      member.sung = sung;
      member.loud = now.loud || 0;
      member.cool = Math.max(0, member.cool - 1);
      while (member.pos < spec.total) {
        if (!isVowel(spec.letters[member.pos])) {
          if (member.keys < 1) break;
          member.keys -= 1;
        } else {
          if (!event || member.cool > 0) break;
          event = false;
          member.cool = COOL;
        }
        member.pos += 1;
        state.good.push(j);
      }
    });
    state.finished = tick >= spec.clock - 1 || state.members.every((member) => member.pos >= spec.total);
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.clock);
    state.members.forEach((member, j) => {
      out.player[j].pos = member.pos;
      out.player[j].loud = member.loud;
    });
    for (const j of state.good) out.good(j);
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + member.pos / spec.total, 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    let typed = 0;
    let sung = 0;
    let act = 0;
    let loud = 0;
    for (let i = 0; i < spec.total; i++) {
      const vowel = isVowel(spec.letters[i]);
      if (spec.times[i] <= tick) { if (vowel) sung += 1; else typed += 1; }
      if (vowel && tick >= spec.times[i] && tick < spec.times[i] + 8) loud = 220;
      if (vowel && tick === spec.times[i]) act = 1;
    }
    return { act, typed, sung, loud };
  },
};
