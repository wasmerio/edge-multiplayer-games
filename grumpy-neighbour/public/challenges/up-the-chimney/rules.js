// Up the Chimney: the cast sings in turn, one note each, and every note must be a step above the last.
const LEAD = 24;
const GRACE = 6;
const VOICED = 5;
const OCTAVE = 24;
// Button ticks per quarter-tone of slide: the button stands in for a voice.
export const RATE = 2;
export const LOW = 2;
// By level; level 0 is the practice: four slow turns with a wide step.
const LEN = [50, 45, 36, 30];
const TURNS = [4, 10, 12, 11];
const HIGH = [15, 15, 9, 9];
const STEPS = [[6, 8], [4, 6, 8], [4, 6], [4, 6]];

const mod = (value) => ((value % OCTAVE) + OCTAVE) % OCTAVE;
const wrap = (note) => { while (note > 255) note -= OCTAVE; while (note < 1) note += OCTAVE; return note; };
// How far a note lies above (or, going down, below) the last one, octaves folded.
export const rise = (note, last, dir) => mod(dir * (note - last));

// Where a challenge tick falls: which turn and how far into it; null before the first and after the last.
export function locate(spec, tick) {
  const turn = Math.floor((tick - LEAD) / spec.len);
  if (tick < LEAD || turn >= spec.turns.length) return null;
  return { turn, into: (tick - LEAD) % spec.len };
}

export default {
  id: "up-the-chimney",
  category: "voice",
  verb: "Sing a step higher",
  cast: 3,
  sensors: ["pitch"],
  length: "medium",
  timeout: "score",
  signals: ["pitch"],
  player: ["pitch", "steps"],
  shared: ["cursor", "last", "ok", "seen", "steps"],

  setup(rng, { level }) {
    let note = rng.int(37, 60);
    const turns = [{ dir: 1, step: 0, note, hold: 6 }];
    for (let t = 1; t < TURNS[level]; t++) {
      const dir = level === 3 && t > 5 ? -1 : 1;
      const step = rng.pick(STEPS[level]);
      note = 37 + mod(note + dir * step - 37);
      turns.push({ dir, step, note, hold: step * RATE });
    }
    return { level, len: LEN[level], high: HIGH[level], lead: LEAD, turns, total: LEAD + turns.length * LEN[level] };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, last: 0, steps: 0, ok: 0, seen: 0,
      members: Array.from({ length: Math.max(1, cast) }, () => ({ pitch: 0, steps: 0, samples: [], slide: 0, sliding: false })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    const at = locate(spec, tick);
    state.members.forEach((member, j) => { member.pitch = input[j]?.pitch || 0; });
    if (!at) { state.finished = tick >= spec.total - 1; return; }
    const holder = at.turn % state.members.length;
    const member = state.members[holder];
    const { dir } = spec.turns[at.turn];
    const from = state.last || spec.turns[0].note;
    if (at.into === 0) { member.samples = []; member.slide = 0; member.sliding = false; state.beat = true; }
    if (member.pitch > 0 && at.into >= GRACE) member.samples.push(member.pitch);
    const held = Boolean(input[holder]?.act);
    if (input[holder]?.tap) { member.sliding = true; member.slide = 0; }
    if (!held) member.sliding = false;
    if (member.sliding) member.slide += 1;
    const slid = member.slide >= RATE ? wrap(from + dir * Math.floor(member.slide / RATE)) : 0;
    if (!member.pitch) member.pitch = slid;
    if (at.into < spec.len - 1) return;

    let note = 0;
    if (member.samples.length >= VOICED) {
      const sorted = [...member.samples].sort((a, b) => a - b);
      const median = sorted[sorted.length >> 1];
      // A note is a steady pitch: half of what was heard lies close to the middle.
      if (sorted.filter((each) => Math.abs(each - median) <= 3).length * 2 >= sorted.length) note = median;
    }
    if (!note) note = slid;
    state.seen |= 1 << at.turn;
    let hit = false;
    if (note && !state.last) hit = at.turn === 0;
    else if (note) {
      const up = rise(note, state.last, dir);
      hit = up >= LOW && up <= spec.high;
      if (hit) { state.steps += 1; member.steps += 1; }
    }
    if (note) state.last = note;
    if (hit) state.ok |= 1 << at.turn;
    (hit ? state.good : state.bad).push(holder);
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    out.shared.last = state.last;
    out.shared.ok = state.ok;
    out.shared.seen = state.seen;
    out.shared.steps = state.steps;
    state.members.forEach((member, j) => {
      out.player[j].pitch = member.pitch;
      out.player[j].steps = member.steps;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => Math.max(0, Math.min(1, state.steps / (spec.turns.length - 1))),

  done: (state) => state.finished,

  // Every seat sings the turn's note: only the turn-holder is heard.
  perfect(spec, tick) {
    const at = locate(spec, tick);
    if (!at) return { act: 0, pitch: 0 };
    const turn = spec.turns[at.turn];
    const sing = at.into >= 8 && at.into < spec.len - 6;
    return { act: at.into >= 8 && at.into < 8 + turn.hold ? 1 : 0, pitch: sing ? turn.note : 0 };
  },
};
