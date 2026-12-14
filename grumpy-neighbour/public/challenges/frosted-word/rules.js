// Frosted Word: a winter word hides behind frosted panes, and the cast picks its missing letters in turn.
const TINY = ["ice", "elf", "toy", "sky", "pie", "hat", "fur", "jam", "nut", "owl", "fox", "mug", "cap"];
const SHORT = [
  "snow", "sled", "star", "bell", "gift", "tree", "coat", "wool", "pine", "cold", "wind", "hymn", "cocoa", "holly", "carol", "elves",
  "frost", "scarf", "candy", "angel", "light", "choir", "robin", "sugar", "spice", "toast", "glove", "boots", "sleet", "north",
  "feast", "merry", "jolly", "cabin", "igloo", "skate", "flake", "chill", "icing",
];
const MEDIUM = [
  "tinsel", "candle", "sleigh", "ribbon", "mittens", "chimney", "pudding", "present", "winter", "frosty", "icicle", "lantern",
  "blanket", "snowman", "cracker", "holiday", "turkey", "garland", "cookie", "sweater", "jingle", "bauble", "wreath", "fleece",
  "parcel", "skiing", "advent", "nutmeg", "penguin", "mitten", "frozen", "sledge",
];
const LONG = [
  "reindeer", "stocking", "snowflake", "mistletoe", "nutcracker", "gingerbread", "fireplace", "snowstorm", "cinnamon", "blizzard",
  "snowball", "ornament", "chestnut", "toboggan", "evergreen", "wonderland", "marshmallow", "christmas", "fireside", "starlight",
  "earmuffs", "snowdrift", "decoration", "celebrate", "hibernate", "avalanche", "candlelight", "snowshoes",
];
// By level; level 0 is the practice: one three-letter word, its last pane frosted, four tiles.
const POOLS = [TINY, SHORT, MEDIUM, LONG];
const WORDS = [1, 2, 3, 3];
const HIDDEN = [1, 2, 3, 4];
const TURN = [150, 90, 75, 60];
const BUDGET = [200, 360, 250, 250];
const CRACKS = [0, 0, 0, 3];
const RARE = "jqvxz";
const PAUSE = 30;
// How a flawless cast paces itself: a lead, one letter per pace, a gap between words.
const LEAD = 30;
const PACE = 24;
const GAP = 36;

const code = (char) => char.charCodeAt(0) - 96;
const full = (word) => (1 << word.text.length) - 1;

function open(state, spec, index, tick) {
  const word = spec.words[index];
  state.word = index;
  state.panes = word.free;
  // The letters already on show cannot be picked again.
  state.tried = [...word.text].reduce((bits, char) => (word.hidden.includes(code(char)) ? bits : bits | (1 << code(char))), 0);
  state.phase = 0;
  state.wordAt = tick;
  state.turnAt = tick;
}

function close(state, phase, tick) {
  state.phase = phase;
  state.until = tick + PAUSE;
}

export default {
  id: "frosted-word",
  category: "brain",
  verb: "Guess the frosted word",
  cast: 3,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["letter", "word"],
  player: ["right", "wrong"],
  shared: ["word", "panes", "triedLo", "triedHi", "turn", "left", "clock", "status"],

  setup(rng, { level, cast }) {
    const need = HIDDEN[level];
    const pool = rng.shuffle(POOLS[level].filter((text) => new Set(text).size > need));
    const words = pool.slice(0, WORDS[level]).map((text) => {
      const letters = level === 0 ? [text[text.length - 1]] : rng.shuffle([...new Set(text)]).slice(0, need);
      const free = [...text].reduce((bits, char, i) => (letters.includes(char) ? bits : bits | (1 << i)), 0);
      return { text, hidden: letters.map(code), free };
    });
    const decoys = rng.shuffle([...RARE].map(code).filter((each) => each !== words[0].hidden[0])).slice(0, 3);
    const tiles = level === 0 ? [...words[0].hidden, ...decoys].sort((a, b) => a - b) : Array.from({ length: 26 }, (_, i) => i + 1);
    return { level, cast: Math.max(1, cast || 1), words, tiles, turn: TURN[level], budget: BUDGET[level], maxCracks: CRACKS[level] };
  },

  start(spec, cast) {
    const state = {
      spec, cast: Math.max(1, cast), tick: 0, turn: 0, until: 0, cracks: 0, cleared: 0, found: 0,
      members: Array.from({ length: cast }, () => ({ right: 0, wrong: 0 })), good: [], bad: [], finished: false,
    };
    open(state, spec, 0, 0);
    return state;
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    if (state.finished) return;
    if (state.phase !== 0) {
      if (tick < state.until) return;
      const shattered = spec.maxCracks > 0 && state.cracks >= spec.maxCracks;
      if (shattered || state.word + 1 >= spec.words.length) state.finished = true;
      else open(state, spec, state.word + 1, tick);
      return;
    }
    if (tick - state.wordAt >= spec.budget) { close(state, 2, tick); return; }
    if (tick - state.turnAt >= spec.turn) { state.turn += 1; state.turnAt = tick; }
    const j = state.turn % state.cast;
    const letter = input[j]?.letter || 0;
    if (input[j]?.word !== state.word + 1 || letter < 1 || letter > 26 || state.tried & (1 << letter)) return;
    const word = spec.words[state.word];
    state.tried |= 1 << letter;
    state.turn += 1;
    state.turnAt = tick;
    if (word.hidden.includes(letter)) {
      [...word.text].forEach((char, i) => { if (code(char) === letter) state.panes |= 1 << i; });
      state.members[j].right += 1;
      state.found += 1;
      state.good.push(j);
      if (state.panes === full(word)) { state.cleared += 1; close(state, 1, tick); }
      return;
    }
    state.cracks += 1;
    state.members[j].wrong += 1;
    state.bad.push(j);
    if (spec.maxCracks > 0 && state.cracks >= spec.maxCracks) close(state, 2, tick);
  },

  publish(state, out) {
    const playing = state.phase === 0 && !state.finished;
    out.shared.word = state.word;
    out.shared.panes = state.panes;
    out.shared.triedLo = (state.tried >> 1) & 0x1fff;
    out.shared.triedHi = (state.tried >> 14) & 0x1fff;
    out.shared.turn = state.turn;
    out.shared.left = playing ? Math.max(0, state.spec.turn - (state.tick - state.turnAt)) : 0;
    out.shared.clock = playing ? Math.max(0, state.spec.budget - (state.tick - state.wordAt)) : 0;
    out.shared.status = state.phase + 4 * Math.min(255, state.cracks);
    state.members.forEach((member, j) => {
      out.player[j].right = Math.min(255, member.right);
      out.player[j].wrong = Math.min(255, member.wrong);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  // Words cleared over words shown, a little for each letter found, less for each crack.
  score(state, spec) {
    const letters = spec.words.reduce((sum, word) => sum + word.hidden.length, 0);
    const earned = 0.7 * (state.cleared / spec.words.length) + 0.3 * (state.found / letters);
    return Math.max(0, Math.min(1, earned - 0.08 * state.cracks));
  },

  done: (state) => state.finished,

  perfect(spec, tick, j) {
    let from = LEAD;
    let guess = 0;
    for (let index = 0; index < spec.words.length; index++) {
      const hidden = spec.words[index].hidden;
      const k = Math.floor((tick - from) / PACE);
      if (tick >= from && k < hidden.length && (guess + k) % spec.cast === j) return { act: 0, letter: hidden[k], word: index + 1 };
      from += hidden.length * PACE + GAP;
      guess += hidden.length;
    }
    return { act: 0, letter: 0, word: 0 };
  },
};
