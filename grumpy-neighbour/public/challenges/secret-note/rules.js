// Secret Note: a note in secret signs; the cast holds the key in parts and enters the letter under each sign.
const START = 30;
const GAP = 20;
const LOCK = 20;
const TILES = 8;
const SPAN = 120;
const LONGEST = 14;
// By level; level 0 is the practice: one three-letter word and five signs.
const WORDS = [1, 2, 2, 2];
const SIGNS = [5, 6, 8, 8];
const LIMIT = [240, 900, 900, 900];
const PLAIN = ["★", "●", "▲", "■", "◆", "✚", "☾", "♪", "♥", "♣"];
const ALIKE = ["▲", "▼", "△", "▽", "◆", "◇", "●", "○", "■", "□", "★", "☆"];
const SHORT = "elf toy fir ivy hat pie jam nut owl fox sky ice bow cup mug".split(" ");
const FOUR = "snow bell gift star tree sock card sled wish coal milk door note song cake glow pine yule nose wool".split(" ");
const LONG = "mittens sleigh candle reindeer stocking chimney snowman present cracker icicle tinsel garland blanket pudding lantern cookies holiday milkman wreath carols".split(" ");
const LISTS = [SHORT, FOUR, LONG, LONG];
const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

// One entry as one signal value: the position, the letter tile, and a bit that flips so a repeat is seen.
export const encode = (pos, tile, flip) => 1 + flip * SPAN + pos * TILES + tile;
const decode = (value) => {
  const rest = value - 1;
  if (rest < 0 || rest >= SPAN * 2) return null;
  return { pos: Math.floor((rest % SPAN) / TILES), tile: rest % TILES };
};
export const letterAt = (spec, pos) => spec.key[spec.note[pos]].letter;

export default {
  id: "secret-note",
  category: "brain",
  verb: "Decode the note",
  cast: 3,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["move"],
  player: ["got", "wrong", "lock"],
  shared: ["filled", "clock"],

  setup(rng, { level, cast }) {
    const words = [];
    let used = "";
    for (const word of rng.shuffle(LISTS[level])) {
      const next = [...new Set(used + word)].join("");
      if (words.length >= WORDS[level] || next.length > SIGNS[level] || words.join("").length + word.length > LONGEST) continue;
      words.push(word);
      used = next;
    }
    const letters = [...used, ...rng.shuffle([...ALPHABET].filter((char) => !used.includes(char)))].slice(0, SIGNS[level]);
    const signs = rng.shuffle(level >= 2 ? ALIKE : PLAIN);
    // The note's own signs are dealt first, so every caroller can read some of it.
    const key = rng.shuffle(letters.map((letter, i) => ({ sign: signs[i], letter, owner: i % Math.max(1, cast) })));
    const note = [...words.join("")].map((char) => key.findIndex((pair) => pair.letter === char));
    return {
      level, key, note, words: words.map((word) => word.length), tiles: [...letters].sort(), limit: LIMIT[level],
      // At level 3 the key is covered after a few seconds.
      hide: level === 3 ? (cast > 1 ? 150 : 240) : 0,
    };
  },

  start(spec, cast) {
    return {
      tick: 0, filled: spec.note.map(() => false), good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ last: 0, got: 0, wrong: 0, lock: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick + 1;
    state.members.forEach((member, j) => {
      const locked = member.lock > 0;
      if (locked) member.lock -= 1;
      const value = input[j]?.move || 0;
      if (value === member.last) return;
      member.last = value;
      const entry = decode(value);
      if (!entry || locked || entry.pos >= spec.note.length || entry.tile >= spec.tiles.length || state.filled[entry.pos]) return;
      if (spec.tiles[entry.tile] === letterAt(spec, entry.pos)) { state.filled[entry.pos] = true; member.got += 1; state.good.push(j); return; }
      member.wrong += 1;
      member.lock = LOCK;
      state.bad.push(j);
    });
  },

  publish(state, out) {
    out.shared.filled = state.filled.reduce((bits, done, pos) => bits | (done ? 1 << pos : 0), 0);
    out.shared.clock = Math.min(65535, state.tick);
    state.members.forEach((member, j) => {
      out.player[j].got = member.got;
      out.player[j].wrong = Math.min(255, member.wrong);
      out.player[j].lock = member.lock;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  // Letters decoded over all, less a quarter letter for every wrong entry.
  score(state) {
    const wrong = state.members.reduce((sum, member) => sum + member.wrong, 0);
    return Math.max(0, Math.min(1, (state.filled.filter(Boolean).length - wrong * 0.25) / state.filled.length));
  },

  done: (state, spec) => state.filled.every(Boolean) || state.tick >= spec.limit,

  // Each caroller enters the letters under their own signs, in order, one every GAP ticks.
  perfect(spec, tick, j) {
    const mine = spec.note.map((at, pos) => pos).filter((pos) => spec.key[spec.note[pos]].owner === j);
    if (tick < START || !mine.length) return { act: 0, move: 0 };
    const n = Math.min(mine.length - 1, Math.floor((tick - START) / GAP));
    return { act: 0, move: encode(mine[n], spec.tiles.indexOf(letterAt(spec, mine[n])), n % 2) };
  },
};
