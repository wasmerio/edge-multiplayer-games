// Flag Letters: signal a word letter by letter; each letter is a pose of two arms, held and then dropped.
export const ON_AT = 100;
// A tick in the asked pose adds two, any other tick takes one away: fifteen clean ticks arm the letter.
export const HOLD = 30;
const QUIET = 3;
const LEAD = 20;
const SLOT = 40;
const SHOWN = 24;
const PERFECT = 220;
// Each letter's pose as [left, right]: 0 the hand is down, 1 it is low, 2 it is high.
export const POSES = { O: [2, 2], N: [2, 1], E: [1, 2], A: [1, 1], S: [2, 0], T: [0, 2], L: [1, 0], R: [0, 1] };
// By level; level 0 is the practice: both hands high, then left high and right low.
const WORDS = [
  ["ON"],
  ["STAR", "NOEL", "TREE", "ROSE", "NOTE", "NEST", "SALT", "NOSE", "TALE", "LANE", "SEAL", "TOES", "EARS", "REST", "SLOT", "RENT"],
  ["SANTA", "ROAST", "TOAST", "TREAT", "SLEET", "STONE", "TASTE", "SNORE", "STARS", "TREES", "LEARN", "ALERT", "NOTES", "ATLAS"],
  ["ANTLER", "STOLEN", "TREATS", "ROTTEN", "LESSON", "NESTLE", "SETTLE", "ORNATE", "TASSEL", "LANTERN", "TOASTER", "TREASON"],
];
const LIMIT = [240, 600, 660, 720];

const side = (high, low) => (high >= ON_AT ? 2 : low >= ON_AT ? 1 : 0);

export default {
  id: "flag-letters",
  category: "brain",
  verb: "Signal the word",
  cast: 1,
  sensors: ["motion"],
  length: "medium",
  timeout: "score",
  signals: ["tl", "tr", "bl", "br"],
  player: ["sent", "held", "armed", "left", "right"],
  shared: ["cursor"],

  setup(rng, { level }) {
    return { level, word: rng.pick(WORDS[level]), total: LIMIT[level] };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, finished: false, good: [], beat: false,
      members: Array.from({ length: cast }, () => ({ sent: 0, held: 0, quiet: 0, armed: false, left: 0, right: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.beat = false;
    state.tick = tick;
    state.members.forEach((member, j) => {
      const got = input[j] ?? {};
      member.left = side(got.tl || 0, got.bl || 0);
      member.right = side(got.tr || 0, got.br || 0);
      if (member.sent >= spec.word.length) return;
      const [left, right] = POSES[spec.word[member.sent]];
      if (!member.armed) {
        member.held = member.left === left && member.right === right ? member.held + 2 : Math.max(0, member.held - 1);
        if (member.held >= HOLD) { member.armed = true; member.quiet = 0; state.beat = true; }
        return;
      }
      member.quiet = member.left === 0 && member.right === 0 ? member.quiet + 1 : 0;
      if (member.quiet < QUIET) return;
      member.sent += 1;
      member.armed = false;
      member.held = 0;
      state.good.push(j);
    });
    if (tick >= spec.total - 1 || state.members.every((member) => member.sent >= spec.word.length)) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    state.members.forEach((member, j) => {
      out.player[j].sent = member.sent;
      out.player[j].held = Math.min(HOLD, member.held);
      out.player[j].armed = member.armed ? 1 : 0;
      out.player[j].left = member.left;
      out.player[j].right = member.right;
    });
    for (const j of state.good) out.good(j);
    if (state.beat) out.beat();
  },

  // Only the whole word delights: a word with letters missing tops out at 0.8 of its share.
  score: (state, spec) => state.members.reduce((sum, member) => sum + (member.sent >= spec.word.length ? 1 : (0.8 * member.sent) / spec.word.length), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = tick - LEAD;
    const letter = at >= 0 && at % SLOT < SHOWN ? spec.word[Math.floor(at / SLOT)] : null;
    const [left, right] = letter ? POSES[letter] : [0, 0];
    return { act: 0, tl: left === 2 ? PERFECT : 0, bl: left === 1 ? PERFECT : 0, tr: right === 2 ? PERFECT : 0, br: right === 1 ? PERFECT : 0 };
  },
};
