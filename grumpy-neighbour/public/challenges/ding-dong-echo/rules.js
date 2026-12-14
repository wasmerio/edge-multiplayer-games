// Ding Dong Echo: the bell plays a few notes, the cast sings its ups and downs back from any note.
export const LEAD = 15;
const TAIL = 12;
const HEAD = 20;
const SLOT = 30;
// A sung note is a pitch held for STABLE ticks within NEAR quarter-tones; a step is STEP quarter-tones or more.
const STABLE = 6;
const NEAR = 2;
const STEP = 3;
const RANGE = 16;
const BASE = 40;
// By level; level 0 is the practice: a low ding, then a much higher dong.
const PHRASES = [1, 2, 2, 2];
const NOTES = [2, 3, 4, 5];
const GAPS = [30, 24, 20, 16];
const SIZES = [[16, 18, 20], [10, 12, 14], [8, 10, 12], [6, 8, 10]];

const lengthOf = (phrase) => phrase.listen + phrase.sing;

// Where a challenge tick falls: which phrase, listening (0) or singing (1), and how far along.
export function locate(spec, tick) {
  let start = 0;
  for (let index = 0; index < spec.phrases.length; index++) {
    const phrase = spec.phrases[index];
    const at = tick - start;
    if (at < phrase.listen) return { index, mode: 0, cursor: at, span: phrase.listen };
    if (at < lengthOf(phrase)) return { index, mode: 1, cursor: at - phrase.listen, span: phrase.sing };
    start += lengthOf(phrase);
  }
  return { index: spec.phrases.length, mode: 0, cursor: 0, span: 1 };
}

// The bell's steps as +1 (up) and -1 (down).
export const stepsOf = (phrase) => phrase.notes.slice(1).map((note, i) => (note > phrase.notes[i] ? 1 : -1));

// How many of the bell's steps the sung ones follow, in order.
function common(sung, bell) {
  let row = bell.map(() => 0);
  for (const dir of sung) {
    const next = [];
    bell.forEach((want, i) => next.push(dir === want ? (i ? row[i - 1] : 0) + 1 : Math.max(row[i], i ? next[i - 1] : 0)));
    row = next;
  }
  return row[row.length - 1] ?? 0;
}

export default {
  id: "ding-dong-echo",
  category: "voice",
  verb: "Sing the bell back",
  cast: 1,
  sensors: ["level"],
  length: "medium",
  timeout: "score",
  signals: ["pitch"],
  player: ["pitch", "count", "dirs", "hits", "pct"],
  shared: ["phrase", "mode", "cursor", "span"],

  setup(rng, { level }) {
    const phrases = [];
    for (let p = 0; p < PHRASES[level]; p++) {
      const notes = [0];
      while (notes.length < NOTES[level]) {
        const last = notes[notes.length - 1];
        const size = rng.pick(SIZES[level]);
        let dir = level === 0 ? 1 : rng.pick([-1, 1]);
        if (Math.abs(last + dir * size) > RANGE) dir = -dir;
        let next = last + dir * size;
        while (notes.includes(next)) next += dir * 2;
        notes.push(next);
      }
      const low = Math.min(...notes);
      phrases.push({ notes: notes.map((note) => note - low), listen: LEAD + (notes.length - 1) * GAPS[level] + TAIL, sing: HEAD + notes.length * SLOT });
    }
    return {
      level, gap: GAPS[level], phrases,
      steps: phrases.reduce((sum, phrase) => sum + phrase.notes.length - 1, 0),
      total: phrases.reduce((sum, phrase) => sum + lengthOf(phrase), 0),
    };
  },

  start(spec, cast) {
    return {
      spec, at: locate(spec, 0),
      members: Array.from({ length: cast }, () => ({ pitch: 0, phrase: -1, held: 0, run: 0, last: 0, count: 0, dirs: [], hits: 0, values: [] })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const at = locate(spec, tick);
    state.at = at;
    if (at.index >= spec.phrases.length) { state.finished = true; return; }
    const phrase = spec.phrases[at.index];
    const bell = stepsOf(phrase);
    if (at.mode === 0) state.beat = at.cursor >= LEAD && (at.cursor - LEAD) % spec.gap === 0 && (at.cursor - LEAD) / spec.gap < phrase.notes.length;
    state.members.forEach((member, j) => {
      const pitch = input[j]?.pitch || 0;
      member.pitch = pitch;
      if (member.phrase !== at.index) Object.assign(member, { phrase: at.index, held: 0, run: 0, last: 0, count: 0, dirs: [], hits: 0 });
      if (at.mode === 0 || !pitch) { member.run = 0; return; }
      if (member.run > 0 && Math.abs(pitch - member.held) <= NEAR) member.run += 1;
      else { member.held = pitch; member.run = 1; }
      if (member.run !== STABLE) return;
      if (member.count === 0) { member.count = 1; member.last = member.held; return; }
      if (Math.abs(member.held - member.last) < STEP) return;
      member.dirs.push(member.held > member.last ? 1 : -1);
      member.last = member.held;
      member.count = Math.min(255, member.count + 1);
      const hits = common(member.dirs, bell);
      (hits > member.hits ? state.good : state.bad).push(j);
      member.hits = hits;
      // A step too many costs half a step: sliding up and down like a siren earns nothing.
      member.values[at.index] = Math.max(0, hits - Math.max(0, member.dirs.length - bell.length) * 0.5);
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.phrase = state.at.index;
    out.shared.mode = state.at.mode;
    out.shared.cursor = state.at.cursor;
    out.shared.span = state.at.span;
    state.members.forEach((member, j) => {
      out.player[j].pitch = member.pitch;
      out.player[j].count = member.count;
      // The first eight sung steps, one bit each: set for a step up.
      out.player[j].dirs = member.dirs.slice(0, 8).reduce((bits, dir, i) => bits | (dir > 0 ? 1 << i : 0), 0);
      out.player[j].hits = member.hits;
      out.player[j].pct = Math.round(each(member, state.spec) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + each(member, spec), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = locate(spec, tick);
    const phrase = spec.phrases[at.index];
    const into = at.cursor - HEAD + 10;
    if (!phrase || at.mode === 0 || into < 0) return { act: 0, pitch: 0 };
    const note = Math.floor(into / 24);
    return { act: 0, pitch: note < phrase.notes.length && into % 24 < 16 ? BASE + phrase.notes[note] : 0 };
  },
};

function each(member, spec) {
  const sum = member.values.reduce((total, value) => total + (value || 0), 0);
  return Math.max(0, Math.min(1, sum / Math.max(1, spec.steps)));
}
