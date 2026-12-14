// Lost Note: hum a note, slide your voice away while the lamp is out, then hum the same note again.
const GRACE = 15;
const MIN_VOICED = 8;
const BAND = 4;
const SPAN = [28, 56];
const SHIFT = 14;
const KEEP = [2, 4];
// By level: rounds, ticks to hum, to slide, to hum again, returns per round, semitones (x2) the slide must travel.
const LEVELS = [
  { rounds: 1, hum: 45, gap: 60, back: 45, returns: 1, need: 8 },
  { rounds: 3, hum: 60, gap: 90, back: 60, returns: 1, need: 8 },
  { rounds: 3, hum: 60, gap: 120, back: 60, returns: 1, need: 12 },
  { rounds: 2, hum: 60, gap: 120, back: 60, returns: 2, need: 12 },
];

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

export function phaseAt(spec, tick) {
  for (let index = 0; index < spec.phases.length; index++) {
    const phase = spec.phases[index];
    if (tick < phase.from + phase.len) return { index, phase, into: tick - phase.from };
  }
  return null;
}

export default {
  id: "lost-note",
  category: "voice",
  verb: "Find your note",
  cast: 1,
  sensors: ["pitch"],
  length: "medium",
  timeout: "score",
  signals: ["pitch"],
  player: ["pitch", "note", "band", "pct"],
  shared: ["cursor", "kind"],

  setup(rng, { level }) {
    const table = LEVELS[level];
    const rounds = [];
    const phases = [];
    let from = 0;
    const add = (kind, len, round) => { phases.push({ kind, from, len, round }); from += len; };
    for (let r = 0; r < table.rounds; r++) {
      const before = rounds.length ? rounds[rounds.length - 1].note : -99;
      const note = rng.pick(Array.from({ length: SPAN[1] - SPAN[0] + 1 }, (_, i) => SPAN[0] + i).filter((n) => Math.abs(n - before) > BAND + 2));
      rounds.push({ note, away: note < 42 ? note + SHIFT : note - SHIFT });
      add(0, table.hum, r);
      for (let k = 0; k < table.returns; k++) { add(1, table.gap, r); add(2, table.back, r); }
    }
    return { level, rounds, phases, need: table.need, units: table.rounds * table.returns, total: from };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, kind: 0, finished: false, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ pitch: 0, note: 0, band: 0, slid: false, earned: 0, at: -1, samples: [] })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    const at = phaseAt(spec, tick);
    if (!at) { state.finished = true; return; }
    const { phase, into } = at;
    state.kind = phase.kind;
    state.beat = into === 0 && at.index > 0;
    state.members.forEach((member, j) => {
      const pitch = input[j]?.pitch || 0;
      member.pitch = pitch;
      if (member.at !== at.index) { member.at = at.index; member.samples = []; }
      const blocked = phase.kind === 0 && member.band && Math.abs(pitch - member.band) <= BAND;
      if (into >= GRACE && pitch > 0 && !blocked) member.samples.push(pitch);
      if (into !== phase.len - 1) return;
      const heard = member.samples.length >= MIN_VOICED ? median(member.samples) : 0;
      if (phase.kind === 0) member.note = heard;
      else if (phase.kind === 1) member.slid = heard > 0 && member.note > 0 && Math.abs(heard - member.note) >= spec.need;
      else {
        const gap = Math.abs(heard - member.note);
        const got = member.slid && heard > 0 ? (gap <= KEEP[0] ? 1 : gap <= KEEP[1] ? 0.5 : 0) : 0;
        member.earned += got;
        member.slid = false;
        (got >= 0.5 ? state.good : state.bad).push(j);
        if (spec.phases[at.index + 1]?.kind !== 1) member.band = member.note;
      }
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    out.shared.kind = state.kind;
    state.members.forEach((member, j) => {
      out.player[j].pitch = member.pitch;
      out.player[j].note = member.note;
      out.player[j].band = member.band;
      out.player[j].pct = Math.round((member.earned / state.spec.units) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + Math.min(1, member.earned / spec.units), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = phaseAt(spec, tick);
    if (!at) return { act: 0, pitch: 0 };
    const round = spec.rounds[at.phase.round];
    return { act: 0, pitch: at.phase.kind === 1 ? round.away : round.note };
  },
};
