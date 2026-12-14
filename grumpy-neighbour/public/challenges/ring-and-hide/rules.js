// Ring and Hide: ring the bell, then cover the camera before the door opens and stay hidden until it shuts.
const LEAD = 0;
const GAP = 22;
const RING_AT = 8;
const HIDE_FROM = 12;
const GRACE = 2;
// By level; level 0 is the trial: two rings and a slow door.
const RINGS = [2, 4, 5, 5];
const DELAY = [[40, 48], [40, 48], [38, 44], [34, 42]];
const OPEN = [[28, 32], [20, 26], [18, 26], [16, 30]];

const cycleAt = (spec, tick) => {
  let index = 0;
  while (index + 1 < spec.rings.length && tick >= spec.rings[index + 1].start) index++;
  return index;
};

export default {
  id: "ring-and-hide",
  category: "fingers",
  verb: "Ring, then hide",
  cast: 1,
  scales: true,
  sensors: ["motion"],
  length: "short",
  timeout: "score",
  signals: ["hide"],
  player: ["wins", "rung", "hidden", "seen"],
  shared: ["ring", "phase", "at"],

  setup(rng, { level }) {
    const rings = [];
    let start = LEAD;
    for (let i = 0; i < RINGS[level]; i++) {
      const open = start + rng.int(...DELAY[level]);
      const end = open + rng.int(...OPEN[level]);
      rings.push({ start, open, end });
      start = end + GAP;
    }
    return { level, rings, total: start };
  },

  start(spec, cast) {
    return {
      index: 0, phase: 0, at: 0, finished: false, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ wins: 0, rung: false, seen: false, hidden: false, ring: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (tick >= spec.total - GAP) { state.finished = true; return; }
    const index = cycleAt(spec, tick);
    const ring = spec.rings[index];
    state.index = index;
    state.at = tick - ring.start;
    state.phase = tick < ring.open ? 0 : tick < ring.end ? 1 : 2;
    state.beat = tick === ring.open;
    state.members.forEach((member, j) => {
      if (member.ring !== index) Object.assign(member, { ring: index, rung: false, seen: false });
      member.hidden = (input[j]?.hide ?? 0) >= 128;
      if (tick < ring.open - HIDE_FROM + 2 && input[j]?.tap) {
        if (member.hidden) state.bad.push(j);
        else if (!member.rung) { member.rung = true; state.good.push(j); }
      }
      if (tick >= ring.open + GRACE && tick < ring.end - GRACE && !member.hidden && !member.seen) {
        member.seen = true;
        if (member.rung) state.bad.push(j);
      }
      if (tick === ring.end - 1 && member.rung && !member.seen) { member.wins += 1; state.good.push(j); }
    });
  },

  publish(state, out) {
    out.shared.ring = state.index;
    out.shared.phase = state.phase;
    out.shared.at = state.at;
    state.members.forEach((member, j) => {
      out.player[j].wins = member.wins;
      out.player[j].rung = member.rung ? 1 : 0;
      out.player[j].hidden = member.hidden ? 1 : 0;
      out.player[j].seen = member.seen ? 1 : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.wins / spec.rings.length));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const ring = spec.rings[cycleAt(spec, tick)];
    return {
      act: tick === ring.start + RING_AT ? 1 : 0,
      hide: tick >= ring.open - HIDE_FROM && tick < ring.end + 2 ? 255 : 0,
    };
  },
};
