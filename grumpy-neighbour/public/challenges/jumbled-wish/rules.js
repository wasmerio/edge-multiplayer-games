// Jumbled Wish: a winter word comes up jumbled; work it out and type it before its time is up.
const FOUR = ["gift", "bell", "sled", "tree", "wish", "sock", "hymn", "yule"];
const SHORT = ["cocoa", "holly", "candy", "sleigh", "ribbon", "wreath", "cookie", "icicle", "mitten", "turkey", "jingle", "igloo", "choir", "robin", "gloves", "frozen", "fudge", "chilly", "scarf", "winter"];
const MEDIUM = ["chimney", "pudding", "snowman", "blanket", "lantern", "cracker", "sweater", "holiday", "reindeer", "stocking", "snowball", "ornament", "blizzard", "cinnamon", "firewood", "pinecone"];
const LONG = ["snowflake", "mistletoe", "nutcracker", "gingerbread", "fireplace", "chestnuts", "snowstorm", "toboggan", "evergreen", "marzipan"];
// By level, the pool of each word; level 0 is the trial: one short word with two letters swapped.
const POOLS = [[FOUR], [SHORT, SHORT, SHORT], [MEDIUM, MEDIUM, MEDIUM], [MEDIUM, LONG, LONG]];
const SLOT = [220, 275, 275, 275];
const HINT_AFTER = 180;
const PAUSE = 20;
// The flawless player: a breath, then a letter every few ticks, then a rest past the host's pause.
const LEAD = 20;
const KEY = 5;
const GAP = 30;
const LETTERS = "abcdefghiklmnoprstuwy";

function jumbled(rng, word, level) {
  let letters = [...word];
  if (level === 0) {
    const i = rng.int(0, letters.length - 1);
    let j = (i + rng.int(1, letters.length - 1)) % letters.length;
    while (letters[j] === letters[i]) j = (j + 1) % letters.length;
    [letters[i], letters[j]] = [letters[j], letters[i]];
  } else {
    letters = rng.shuffle(letters);
    if (letters.join("") === word) letters.push(letters.shift());
  }
  // At the top level one letter does not belong.
  if (level === 3) letters.splice(rng.int(0, letters.length), 0, rng.pick([...LETTERS].filter((letter) => !word.includes(letter))));
  return letters.join("");
}

const earned = (state, member) => Math.max(0, member.typed - member.lost - state.hints);

function advance(state, spec, tick) {
  for (const member of state.members) { member.banked += earned(state, member); member.typed = 0; member.lost = 0; }
  Object.assign(state, { at: state.at + 1, since: tick, left: spec.slot, hints: 0, given: 0, stuck: 0, stage: 0 });
  if (state.at >= spec.words.length) Object.assign(state, { finished: true, stage: 3, left: 0 });
}

export default {
  id: "jumbled-wish",
  category: "brain",
  verb: "Unjumble the word",
  cast: 1,
  sensors: ["text"],
  length: "medium",
  timeout: "score",
  signals: ["word", "typed", "wrong"],
  player: ["typed", "lost", "earned"],
  shared: ["word", "left", "given", "stage"],

  setup(rng, { level }) {
    const words = [];
    for (const pool of POOLS[level]) {
      const word = rng.pick(pool.filter((each) => !words.some((taken) => taken.word === each)));
      words.push({ word, jumble: jumbled(rng, word, level) });
    }
    return { level, words, slot: SLOT[level], total: words.reduce((sum, each) => sum + each.word.length, 0) };
  },

  start(spec, cast) {
    return {
      at: 0, since: 0, left: spec.slot, hints: 0, given: 0, stuck: 0, stage: 0, pause: 0, finished: false,
      members: Array.from({ length: cast }, () => ({ typed: 0, lost: 0, seen: 0, banked: 0 })),
      good: [], bad: [], beat: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (state.finished) return;
    if (state.pause > 0) {
      state.pause -= 1;
      if (state.pause === 0) advance(state, spec, tick + 1);
      return;
    }
    const length = spec.words[state.at].word.length;
    let moved = false;
    state.members.forEach((member, j) => {
      const got = input[j];
      if (!got || got.word !== state.at + 1) return;
      // The wrong keys are a counter that wraps: what counts is how far it moved.
      const missed = ((got.wrong || 0) - member.seen) & 255;
      member.seen = got.wrong || 0;
      if (missed > 0 && missed < 128) { member.lost = Math.min(255, member.lost + missed); state.bad.push(j); }
      const typed = Math.min(length, got.typed || 0);
      if (typed <= member.typed) return;
      member.typed = Math.min(typed, member.typed + 2);
      moved = true;
      if (member.typed === length) state.good.push(j);
    });
    state.left = spec.slot - (tick - state.since) - 1;
    const solved = state.members.every((member) => member.typed >= length);
    if (solved || state.left <= 0) { state.stage = solved ? 1 : 2; state.pause = PAUSE; return; }
    state.stuck = moved ? 0 : state.stuck + 1;
    if (state.stuck < HINT_AFTER || state.given >= length) return;
    state.stuck = 0;
    state.given = Math.min(length, Math.max(state.given, ...state.members.map((member) => member.typed)) + 1);
    state.hints += 1;
    state.beat = true;
  },

  publish(state, out) {
    out.shared.word = state.at;
    out.shared.left = Math.max(0, state.left);
    out.shared.given = state.given;
    out.shared.stage = state.stage;
    state.members.forEach((member, j) => {
      out.player[j].typed = member.typed;
      out.player[j].lost = member.lost;
      out.player[j].earned = Math.min(255, member.banked + earned(state, member));
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + Math.min(1, (member.banked + earned(state, member)) / spec.total), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    let start = 0;
    for (let index = 0; index < spec.words.length; index++) {
      const length = spec.words[index].word.length;
      const end = start + LEAD + length * KEY + GAP;
      if (tick < end || index === spec.words.length - 1) return { word: index + 1, typed: Math.max(0, Math.min(length, Math.floor((tick - start - LEAD) / KEY))), wrong: 0 };
      start = end;
    }
    return { word: 0, typed: 0, wrong: 0 };
  },
};
