// Handbells: a carol scrolls past in one colour per caroller; ring your bell as each of your notes reaches the line.
const LEAD = 40;
const TAIL = 30;
// By level; level 0 is the practice: a few slow notes taking turns.
const NOTES = [4, 8, 12, 16];
const GAPS = [[20, 22],[18, 22, 26], [14, 18, 24], [12, 16, 22]];
const TOLERANCE = [10, 8, 6, 5];

export default {
  id: "handbells",
  category: "fingers",
  verb: "Ring your bell",
  cast: "all",
  scales: true,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["hits", "extra", "last"],
  shared: ["tick"],

  setup(rng, { level, cast }) {
    // One bell per caroller; with fewer than two, the neighbour's grey bell takes the other turns.
    const bells = Math.max(2, Math.min(8, cast));
    const count = level === 0 ? Math.max(NOTES[0], bells) : Math.max(NOTES[level], bells * 2);
    const notes = [];
    let t = LEAD + rng.int(0, 10);
    let turn = [];
    const shift = rng.int(0, bells - 1);
    for (let i = 0; i < count; i++) {
      if (!turn.length) turn = rng.shuffle([...Array(bells).keys()]);
      notes.push({ t, who: level === 0 ? (i + shift) % bells : turn.pop() });
      t += rng.pick(GAPS[level]);
    }
    return { level, bells, notes, tolerance: TOLERANCE[level], end: notes[notes.length - 1].t + TAIL };
  },

  start(spec, cast) {
    return {
      tick: 0,
      members: Array.from({ length: cast }, (_, j) => ({
        hits: 0, extra: 0, last: 0,
        rung: spec.notes.map(() => false),
        expected: spec.notes.filter((note) => note.who === j).length,
      })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.beat = spec.notes.some((note) => note.t === tick && note.who >= state.members.length);
    if (tick >= spec.end) state.finished = true;
    state.members.forEach((member, j) => {
      if (!input[j]?.tap) return;
      let best = -1;
      spec.notes.forEach((note, i) => {
        if (note.who !== j || member.rung[i] || Math.abs(note.t - tick) > spec.tolerance) return;
        if (best < 0 || Math.abs(note.t - tick) < Math.abs(spec.notes[best].t - tick)) best = i;
      });
      if (best < 0) { member.extra += 1; state.bad.push(j); return; }
      member.rung[best] = true;
      member.hits += 1;
      member.last = best + 1;
      state.good.push(j);
    });
  },

  publish(state, out) {
    out.shared.tick = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].hits = member.hits;
      out.player[j].extra = Math.min(255, member.extra);
      out.player[j].last = member.last;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, (member.hits - member.extra * 0.5) / Math.max(1, member.expected))));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect: (spec, tick, j) => ({ act: spec.notes.some((note) => note.who === j && note.t === tick) ? 1 : 0 }),
};
