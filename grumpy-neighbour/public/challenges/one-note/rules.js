// One Note: everyone hums, slides onto the same note and holds it; octaves are folded, so high and low voices can meet.
export const OCTAVE = 24;
export const LOUD_AT = 40;
// The highest pitch taken for a hum, in quarter-tones above 55 Hz.
const TOP = 108;
const LINGER = 6;
const GRACE = 8;
const SLACK = 0.85;
// By level: the band in quarter-tones, then the lengths of [find, hold min, hold max, rest] and the number of holds.
const BAND = [6, 4, 3, 2];
const HOLDS = [1, 2, 2, 2];
const FIND = [70, 60, 55, 50];
const HOLD = [[60, 60], [80, 100], [100, 120], [120, 140]];
const REST = [0, 40, 36, 34];

export function partAt(spec, tick) {
  for (const part of spec.parts) if (tick < part.from + part.len) return { part, into: tick - part.from };
  return null;
}

// The largest group of voices within the band: where it starts and how many are in it.
function cluster(classes, band) {
  let best = { count: 0, anchor: -1 };
  for (const anchor of classes) {
    if (anchor < 0) continue;
    const count = classes.filter((each) => each >= 0 && (each - anchor + OCTAVE) % OCTAVE <= band).length;
    if (count > best.count) best = { count, anchor };
  }
  return best;
}

// A member's note this tick, or -1: a clear hum, the button for a device that sends no sound, or a hum that just flickered.
function hear(member, sent, lamp) {
  const pitch = sent?.pitch || 0;
  const loud = sent?.loud || 0;
  member.loud = loud;
  if (pitch >= 1 && pitch <= TOP && loud >= LOUD_AT) { member.note = (pitch - 1) % OCTAVE; member.keep = LINGER; return member.note; }
  if (!pitch && !loud && sent?.act) { member.note = lamp; member.keep = 0; member.loud = 200; return lamp; }
  if (member.keep > 0) { member.keep -= 1; return member.note; }
  return -1;
}

export default {
  id: "one-note",
  category: "voice",
  verb: "Hum the same note",
  cast: "all",
  sensors: ["level"],
  length: "short",
  timeout: "score",
  signals: ["pitch", "loud"],
  player: ["note", "in", "loud", "pct"],
  shared: ["cursor", "anchor", "met"],

  setup(rng, { level, cast }) {
    const parts = [];
    let from = 0;
    const add = (kind, len, note) => { parts.push({ kind, from, len, note }); from += len; };
    for (let i = 0; i < HOLDS[level]; i++) {
      const note = rng.int(BAND[0], OCTAVE - 1 - BAND[0]);
      if (i > 0) add("rest", REST[level], note);
      add("find", i > 0 ? FIND[level] - 10 : FIND[level], note);
      add("hold", rng.int(HOLD[level][0], HOLD[level][1]), note);
    }
    const judged = parts.filter((part) => part.kind === "hold").reduce((sum, part) => sum + part.len - GRACE, 0);
    return { level, band: BAND[level], blind: level === 3, solo: cast === 1, parts, total: from, judged };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, sum: 0, anchor: -1, met: 0,
      members: Array.from({ length: cast }, () => ({ note: -1, keep: 0, loud: 0, voiced: false, in: false, hit: 0, part: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    const at = partAt(spec, tick);
    if (!at) { state.finished = true; state.met = 0; state.anchor = -1; for (const member of state.members) { member.voiced = false; member.in = false; } return; }
    const { part, into } = at;
    const heard = state.members.map((member, j) => hear(member, input[j], part.note));
    // Alone, the neighbour's lamp is the second voice.
    const found = cluster(spec.solo ? [...heard, part.note] : heard, spec.band);
    const together = found.count >= 2;
    state.anchor = together ? found.anchor : -1;
    state.met = 0;
    const judged = part.kind === "hold" && into >= GRACE;
    state.beat = part.kind === "hold" && into === 0;
    state.members.forEach((member, j) => {
      member.voiced = heard[j] >= 0;
      member.in = together && member.voiced && (heard[j] - found.anchor + OCTAVE) % OCTAVE <= spec.band;
      if (into === 0) member.part = 0;
      if (member.in) state.met += 1;
      if (judged && member.in) { member.hit += 1; member.part += 1; }
      if (part.kind === "hold" && into === part.len - 1) (member.part >= (part.len - GRACE) * 0.7 ? state.good : state.bad).push(j);
    });
    if (judged) state.sum += state.met / state.members.length;
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    out.shared.anchor = state.anchor + 1;
    out.shared.met = state.met;
    state.members.forEach((member, j) => {
      out.player[j].note = member.voiced ? member.note + 1 : 0;
      out.player[j].in = member.in ? 1 : 0;
      out.player[j].loud = Math.min(255, member.loud);
      out.player[j].pct = Math.min(100, Math.round((member.hit / Math.max(1, state.spec.judged * SLACK)) * 100));
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => Math.max(0, Math.min(1, state.sum / Math.max(1, spec.judged * SLACK))),

  done: (state) => state.finished,

  perfect(spec, tick, j = 0) {
    const at = partAt(spec, tick);
    if (!at || at.part.kind === "rest" || (at.part.kind === "find" && at.into < 6)) return { act: 0, pitch: 0, loud: 0 };
    return { act: 1, pitch: 1 + at.part.note + OCTAVE * (1 + (j % 3)), loud: 200 };
  },
};
