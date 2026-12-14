// Busy Elf: type the labels for the presents; a key only counts while the elf keeps moving.
const SHORT = ["doll", "kite", "drum", "sled", "yoyo", "ball", "bear", "sock"];
const MEDIUM = ["teddy", "train", "robot", "scarf", "skates", "puzzle", "blocks", "marbles"];
const LONG = ["trumpet", "snowglobe", "telescope", "dollhouse", "paintbox", "rocking"];
// By level: the words on the labels, the motion a moving elf must reach, and for how many ticks it then counts.
const LABELS = [[SHORT], [SHORT, MEDIUM], [SHORT, MEDIUM, MEDIUM], [MEDIUM, LONG, LONG]];
const LINE = [40, 70, 95, 120];
const LASTS = [30, 20, 20, 10];
const LIMIT = [240, 450, 450, 450];
const LEAD = 20;
const GAP = 6;
const MOVING = 220;

// A letter on the wire: a is 1, z is 26.
export const code = (char) => (char ? char.charCodeAt(0) - 96 : 0);

export default {
  id: "busy-elf",
  category: "fingers",
  verb: "Type while you wiggle",
  cast: 1,
  sensors: ["text", "motion"],
  length: "short",
  timeout: "score",
  signals: ["key", "count", "motion"],
  player: ["typed", "level", "moving", "bounce"],
  shared: [],

  setup(rng, { level }) {
    const words = [];
    for (const pool of LABELS[level]) words.push(rng.pick(pool.filter((word) => !words.includes(word))));
    const text = words.join("");
    return { level, words, text, total: text.length, line: LINE[level], lasts: LASTS[level], limit: LIMIT[level] };
  },

  start(spec, cast) {
    return {
      tick: 0, lasts: spec.lasts, good: [], bad: [], finished: false,
      members: Array.from({ length: cast }, () => ({ typed: 0, count: 0, level: 0, still: 255, bounce: 0, ends: wordEnds(spec) })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.members.forEach((member, j) => {
      const got = input[j] || {};
      // The button stands in for a camera that is off.
      member.level = Math.max(got.motion || 0, got.act ? 255 : 0);
      member.still = member.level >= spec.line ? 0 : Math.min(255, member.still + 1);
      const count = got.count || 0;
      // One key press moves the count on by one; a step of up to three forgives a press lost on the way.
      const jump = (count - member.count + 256) % 256;
      member.count = count;
      if (jump < 1 || jump > 3 || member.typed >= spec.total) return;
      if (got.key === code(spec.text[member.typed]) && member.still <= spec.lasts) {
        member.typed += 1;
        if (member.ends.includes(member.typed)) state.good.push(j);
      } else {
        member.bounce = (member.bounce + 1) % 256;
        state.bad.push(j);
      }
    });
    state.finished = tick >= spec.limit - 1 || state.members.every((member) => member.typed >= spec.total);
  },

  publish(state, out) {
    state.members.forEach((member, j) => {
      out.player[j].typed = member.typed;
      out.player[j].level = member.level;
      out.player[j].moving = member.still <= state.lasts ? 1 : 0;
      out.player[j].bounce = member.bounce;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + member.typed / spec.total, 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const pressed = Math.max(0, Math.min(spec.total, Math.floor((tick - LEAD) / GAP) + 1));
    return { act: 0, motion: MOVING, count: pressed, key: pressed ? code(spec.text[pressed - 1]) : 0 };
  },
};

// How many letters are typed when each label is finished.
function wordEnds(spec) {
  let sum = 0;
  return spec.words.map((word) => (sum += word.length));
}
