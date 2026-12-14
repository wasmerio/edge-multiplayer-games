// Snowman Stack: a snowball swings over the snowman; one tap per turn drops it, and only what lands on the ball below stays.
export const LANE = 250;
export const MISS = 65535;
const CENTRE = LANE / 2;
const EDGE = 35;
const PASS = LANE - EDGE * 2;
const TAIL = 20;
// By level; level 0 is the practice: two slow drops onto a wide base.
const BALLS = [2, 4, 5, 7];
const PASSES = [2, 2, 2, 1];
// Lane units per ten ticks.
const SPEED = [[28, 33], [33, 39], [41, 48], [36, 49]];
// Ticks either side of the centre that still land centred.
const SNAP = [6, 5, 4, 4];
const LEAD = [12, 10, 10, 8];
const BASE = [110, 96, 90, 84];
const FIRST = [70, 64, 60, 58];
const SHRINK = [[2, 6], [2, 5], [2, 4], [1, 3]];

// Which turn a challenge tick falls in, and how far into it.
export function slotAt(spec, tick) {
  const index = spec.slots.findIndex((slot) => tick < slot.start + slot.length);
  return index < 0 ? null : { index, slot: spec.slots[index], local: tick - spec.slots[index].start };
}

// The centre of the swinging ball, a turn's own tick after its start.
export function swing(spec, slot, local) {
  const gone = (Math.max(0, local - spec.lead) * slot.speed) / 10;
  const within = gone % PASS;
  const along = Math.floor(gone / PASS) % 2 === 0 ? within : PASS - within;
  return Math.round(slot.side ? LANE - EDGE - along : EDGE + along);
}

export const baseOf = (spec) => ({ lo: CENTRE - spec.base / 2, hi: CENTRE + spec.base / 2 });

export default {
  id: "snowman-stack",
  category: "fingers",
  verb: "Drop the snowball",
  cast: "all",
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: [],
  player: ["landed", "turns"],
  shared: ["t", "b0", "b1", "b2", "b3", "b4", "b5", "b6"],

  setup(rng, { level, cast }) {
    const slots = [];
    let start = 0;
    let width = FIRST[level];
    for (let k = 0; k < BALLS[level]; k++) {
      const speed = rng.int(SPEED[level][0], SPEED[level][1]);
      const cross = Array.from({ length: PASSES[level] }, (_, i) => LEAD[level] + Math.round(((CENTRE - EDGE + PASS * i) * 10) / speed));
      const length = cross[cross.length - 1] + SNAP[level] + 5;
      slots.push({ start, length, speed, side: rng.int(0, 1), width, cross });
      start += length;
      width -= 2 * rng.int(SHRINK[level][0], SHRINK[level][1]);
    }
    return {
      level, cast: Math.max(1, cast || 1), lead: LEAD[level], snap: SNAP[level], base: BASE[level], slots, total: start,
      full: slots.reduce((sum, slot) => sum + slot.width, 0),
    };
  },

  start(spec, cast) {
    return {
      tick: 0, top: baseOf(spec), gained: 0, left: spec.slots.length, last: 0,
      balls: spec.slots.map(() => 0),
      members: Array.from({ length: cast }, () => ({ landed: 0, turns: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    const at = slotAt(spec, tick);
    if (!at || (state.left === 0 && tick >= state.last + TAIL)) { state.finished = true; return; }
    const { index, slot, local } = at;
    if (state.balls[index]) return;
    const who = index % state.members.length;
    const member = state.members[who];
    state.beat = local === spec.lead;
    const settle = (value, good) => {
      state.balls[index] = value;
      state.left -= 1;
      state.last = tick;
      member.turns += 1;
      (good ? state.good : state.bad).push(who);
    };
    if (input[who]?.tap && local >= spec.lead) {
      const target = (state.top.lo + state.top.hi) / 2;
      const off = swing(spec, slot, local) - target;
      const free = (spec.snap * slot.speed) / 10;
      const centre = Math.round(target + Math.sign(off) * Math.max(0, Math.abs(off) - free));
      const lo = Math.max(state.top.lo, centre - slot.width / 2);
      const hi = Math.min(state.top.hi, centre + slot.width / 2);
      if (hi - lo < 1) { settle(MISS, false); return; }
      state.top = { lo, hi };
      state.gained += hi - lo;
      member.landed += 1;
      // A landed ball on the wire: its left edge and its width, in lane units.
      settle((lo << 8) | (hi - lo), hi - lo >= slot.width * 0.6);
    } else if (local === slot.length - 1) settle(MISS, false);
  },

  publish(state, out) {
    out.shared.t = Math.min(65535, state.tick);
    for (let k = 0; k < 7; k++) out.shared[`b${k}`] = state.balls[k] ?? 0;
    state.members.forEach((member, j) => {
      out.player[j].landed = member.landed;
      out.player[j].turns = member.turns;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => Math.max(0, Math.min(1, state.gained / spec.full)),

  done: (state) => state.finished,

  perfect(spec, tick, j) {
    const at = slotAt(spec, tick);
    return { act: at && at.index % spec.cast === j && at.local === at.slot.cross[0] ? 1 : 0 };
  },
};
