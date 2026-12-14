// Odd One Out: words of one kind and one stranger; every performer taps the stranger before the time is up.
// Winter gear, beach, fruit, tools, instruments, birds, furniture, fish, vehicles, baking, weather.
const GROUPS = [
  ["sled", "skis", "skates", "mittens", "scarf", "snow boots"],
  ["sun hat", "flip-flops", "surfboard", "sunscreen", "beach ball", "swimsuit"],
  ["apple", "pear", "plum", "cherry", "banana", "grape"],
  ["hammer", "saw", "drill", "wrench", "pliers", "chisel"],
  ["drum", "flute", "violin", "trumpet", "harp", "guitar"],
  ["robin", "owl", "sparrow", "goose", "swan", "dove"],
  ["chair", "table", "sofa", "bed", "shelf", "stool"],
  ["cod", "trout", "salmon", "herring", "shark", "tuna"],
  ["car", "bus", "tram", "train", "lorry", "ferry"],
  ["flour", "sugar", "butter", "yeast", "icing", "cocoa"],
  ["rain", "fog", "hail", "thunder", "drizzle", "frost"],
];
// Pairs of groups that share no member and no double meaning.
const PAIRS = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 2], [3, 5], [7, 8], [9, 3], [10, 6], [10, 2], [1, 6], [9, 8], [0, 4], [5, 6], [4, 7], [1, 9]];
// By level; level 0 is the practice: one round with plenty of time.
const ROUNDS = [1, 4, 4, 4];
const OPTIONS = [4, 4, 4, 6];
const ASK = [180, 96, 84, 90];
const REVEAL = [30, 16, 20, 20];
const THINK = 20;
// A tap made as the time runs out still counts when it reaches the host a few ticks late.
const GRACE = 6;

function mix(rng, kind, stranger, count) {
  const words = rng.shuffle([...rng.shuffle(kind).slice(0, count - 1), stranger]);
  return { words, odd: words.indexOf(stranger) };
}

// Where a challenge tick falls: which round, and how far into it.
export function locate(spec, tick) {
  const span = spec.ask + spec.reveal;
  const at = tick % span;
  return { index: Math.floor(tick / span), at, mode: at < spec.ask ? 0 : 1 };
}

// The signal a tap sends: the round it was made in and the option, so a late one never lands in the next round.
export const pickOf = (round, option) => 1 + round * 8 + option;

export default {
  id: "odd-one-out",
  category: "brain",
  verb: "Tap the odd one",
  cast: "all",
  sensors: [],
  length: "short",
  timeout: "score",
  signals: ["pick"],
  player: ["pick", "right"],
  shared: ["round", "mode", "left"],

  setup(rng, { level }) {
    const count = OPTIONS[level];
    const rounds = level === 0
      ? [mix(rng, GROUPS[0].slice(0, 3), GROUPS[1][0], count)]
      : rng.shuffle(PAIRS).slice(0, ROUNDS[level]).map((pair) => {
        const [home, away] = rng.shuffle(pair);
        return mix(rng, GROUPS[home], rng.pick(GROUPS[away]), count);
      });
    return { level, options: count, ask: ASK[level], reveal: REVEAL[level], rounds, total: rounds.length * (ASK[level] + REVEAL[level]) };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0), left: spec.ask, early: -1, finished: false, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ picks: spec.rounds.map(() => 0), right: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const at = locate(spec, tick);
    state.at = at;
    state.left = Math.max(0, spec.ask - at.at);
    state.beat =at.at === 0 && at.index < spec.rounds.length;
    if (at.index >= spec.rounds.length) { state.finished = true; return; }
    const closed = state.early >= 0 || at.at >= spec.ask + GRACE;
    state.members.forEach((member, j) => {
      const pick = input[j]?.pick ?? 0;
      if (closed || member.picks[at.index] || pick < 1) return;
      const option = (pick - 1) % 8;
      if ((pick - 1) >> 3 !== at.index || option >= spec.options) return;
      member.picks[at.index] = option + 1;
      if (option === spec.rounds[at.index].odd) { member.right += 1; state.good.push(j); } else state.bad.push(j);
    });
    // The last round does not wait for the clock once everyone has answered.
    if (at.index === spec.rounds.length - 1 && state.early < 0 && state.members.every((member) => member.picks[at.index])) state.early = tick + spec.reveal;
    if (state.early >= 0 && tick >= state.early) state.finished = true;
  },

  publish(state, out) {
    const shut = state.early >= 0 || state.at.mode === 1;
    out.shared.round = state.at.index;
    out.shared.mode = shut ? 1 : 0;
    out.shared.left = shut ? 0 : state.left;
    state.members.forEach((member, j) => {
      out.player[j].pick = member.picks[state.at.index] ?? 0;
      out.player[j].right = member.right;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => member.right / spec.rounds.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = locate(spec, tick);
    if (at.index >= spec.rounds.length || at.at < THINK) return { act: 0, pick: 0 };
    return { act: 0, pick: pickOf(at.index, spec.rounds[at.index].odd) };
  },
};
