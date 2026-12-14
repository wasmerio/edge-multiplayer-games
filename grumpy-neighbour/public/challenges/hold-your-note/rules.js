// Hold Your Note: carollers hum one at a time; each note joins the bands, and the next must sit outside them all.
const LEAD = 15;
const CLASSES = 24;
const KEEP = 3;
const SLACK = 30;
const LOSS = 4;
const MAX_PITCH = 110;
const STAND = 128; // a pitch sent as 128 plus the note is a picked note, heard only while the button is held
// By level; level 0 is the trial: two short turns against one band.
const TURNS = [2, 3, 3, 4];
const SEEDS = [1, 1, 1, 1];
const NEED = [30, 45, 60, 60];

const classOf = (pitch) => (pitch - 1) % CLASSES;
const apart = (a, b) => {
  const d = Math.abs(a - b) % CLASSES;
  return Math.min(d, CLASSES - d);
};
const free = (note, bands) => bands.every((band) => apart(note, band) >= KEEP);
const turnAt = (spec, tick) => (tick < LEAD ? -1 : Math.floor((tick - LEAD) / spec.span));
const fresh = () => ({ ref: 0, run: 0, lost: 0, best: 0, away: 0, note: -1, noteLen: 0 });

function mean(state, spec) {
  let sum = 0;
  for (let t = 0; t < spec.turns; t++) {
    const best = t < state.turn ? state.results[t] ?? 0 : t === state.turn ? state.cur.best : 0;
    sum += Math.min(1, best / spec.need);
  }
  return sum / spec.turns;
}

export default {
  id: "hold-your-note",
  category: "voice",
  verb: "Hum a new note",
  cast: 3,
  sensors: ["pitch"],
  length: "medium",
  timeout: "score",
  signals: ["pitch"],
  player: ["pct"],
  shared: ["turn", "into", "holder", "run", "live", "low", "high"],

  setup(rng, { level }) {
    const turns = TURNS[level];
    const count = SEEDS[level] + turns;
    const gap = Math.floor(CLASSES / count);
    const offset = rng.int(0, CLASSES - 1);
    const notes = rng.shuffle(Array.from({ length: count }, (_, k) => (offset + k * gap) % CLASSES));
    const need = NEED[level];
    return { level, need, span: need + SLACK, turns, seeds: notes.slice(0, SEEDS[level]), notes: notes.slice(SEEDS[level]), total: LEAD + turns * (need + SLACK) };
  },

  start(spec, cast) {
    return { spec, cast, bands: [...spec.seeds], turn: -1, into: 0, cur: fresh(), results: [], live: 0, good: [], bad: [], beat: false, finished: false };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const turn = turnAt(spec, tick);
    if (turn >= spec.turns) { state.finished = true; return; }
    if (turn !== state.turn) {
      if (state.turn >= 0) {
        const { best, note, noteLen } = state.cur;
        if (noteLen >= 10) state.bands.push(note);
        const ok = best >= spec.need * 0.7;
        (ok ? state.good : state.bad).push(state.turn % state.cast);
        state.results[state.turn] = best;
      }
      state.turn = turn;
      state.cur = fresh();
      state.beat = turn >= 0;
    }
    state.into = turn < 0 ? 0 : tick - LEAD - turn * spec.span;
    state.live = 0;
    if (turn < 0) return;
    const cur = state.cur;
    const who = input[turn % state.cast];
    const sent = who?.pitch ?? 0;
    const raw = sent >= STAND ? (who.act ? sent - STAND : 0) : sent;
    const pitch = raw > 0 && raw <= MAX_PITCH ? raw : 0;
    if (pitch > 0) {
      state.live = 1 + classOf(pitch);
      if (cur.ref === 0 || apart(pitch, cur.ref) > KEEP) {
        cur.ref = pitch;
        cur.run = 1;
        cur.away = free(classOf(pitch), state.bands) ? 1 : 0;
      } else cur.run += 1;
      cur.lost = 0;
      if (cur.run > cur.noteLen) { cur.noteLen = cur.run; cur.note = classOf(cur.ref); }
      if (cur.away) cur.best = Math.max(cur.best, cur.run);
    } else if (cur.ref && ++cur.lost > LOSS) { cur.ref = 0; cur.run = 0; }
    if (tick >= spec.total - 1) {
      state.results[turn] = cur.best;
      state.finished = true;
    }
  },

  publish(state, out) {
    const bits = (from) => state.bands.reduce((mask, band) => (band >= from && band < from + 16 ? mask | (1 << (band - from)) : mask), 0);
    out.shared.turn = Math.max(0, state.turn);
    out.shared.into = state.into;
    out.shared.holder = state.turn < 0 ? 0 : state.turn % state.cast;
    out.shared.run = state.turn < 0 ? 0 : state.cur.run * state.cur.away;
    out.shared.live = state.live;
    out.shared.low = bits(0);
    out.shared.high = bits(16);
    const pct = Math.round(mean(state, state.spec) * 100);
    for (let j = 0; j < state.cast; j++) out.player[j].pct = pct;
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: mean,

  done: (state) => state.finished,

  perfect(spec, tick) {
    const turn = turnAt(spec, tick);
    if (turn < 0 || turn >= spec.turns) return { act: 0 };
    return { act: 1, pitch: 25 + spec.notes[turn] };
  },
};
