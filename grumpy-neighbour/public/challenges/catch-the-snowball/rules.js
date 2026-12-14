// Catch the Snowball: the holder aims a throw at the next caroller, who catches it on the button as it lands.
const START = 24;
const AIM = 16;
// By level; level 0 is the practice: three slow throws and a wide catch margin.
const THROWS = [3, 8, 10, 12];
const FLIGHT = [36, 30, 26, 22];
const SLOT = [66, 54, 46, 40];
const TOLERANCE = [10, 7, 5, 4];
const MIN_RING = 3;

const throwAt = (spec, k) => START + k * spec.slot;
const landAt = (spec, k) => throwAt(spec, k) + spec.flight;

export default {
  id: "catch-the-snowball",
  category: "fingers",
  verb: "Throw and catch",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["aim"],
  player: ["hits", "extra"],
  shared: ["tick", "thrown", "caught"],

  setup(rng, { level, cast }) {
    const ring = Math.max(MIN_RING, cast);
    const holders = [0];
    for (let k = 0; k < THROWS[level]; k++) {
      const here = holders[k];
      const before = k > 0 ? holders[k - 1] : -1;
      const options = [];
      for (let seat = 0; seat < ring; seat++) if (seat !== here && (ring < 4 || seat !== before)) options.push(seat);
      holders.push(rng.pick(options));
    }
    return { level, ring, cast, holders, flight: FLIGHT[level], slot: SLOT[level], tolerance: TOLERANCE[level] };
  },

  start(spec, cast) {
    const slots = spec.holders.length - 1;
    const roles = spec.holders.slice(0, slots).reduce((sum, holder, k) => sum + (holder < cast ? 1 : 0) + (spec.holders[k + 1] < cast ? 1 : 0), 0);
    return {
      cast, tick: 0, roles, good: [], bad: [], beat: false,
      thrown: spec.holders.slice(1).map(() => false),
      caught: spec.holders.slice(1).map(() => false),
      members: Array.from({ length: cast }, () => ({ hits: 0, extra: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.tick = tick;
    state.good = [];
    state.bad = [];
    state.beat = false;
    const slots = spec.holders.length - 1;
    for (let k = 0; k < slots; k++) {
      const holder = spec.holders[k];
      const target = spec.holders[k + 1];
      const at = throwAt(spec, k);
      if (holder >= state.cast && tick === at) { state.thrown[k] = true; state.beat = true; }
      if (holder < state.cast && tick >= at - AIM && tick <= at && !state.thrown[k] && input[holder]?.aim === target + 1) {
        state.thrown[k] = true;
        state.members[holder].hits += 1;
        state.good.push(holder);
        state.beat = true;
      }
      if (target >= state.cast && state.thrown[k] && tick === landAt(spec, k)) state.caught[k] = true;
    }
    state.members.forEach((member, j) => {
      if (!input[j]?.tap) return;
      for (let k = 0; k < slots; k++) {
        if (spec.holders[k + 1] !== j || !state.thrown[k] || state.caught[k] || Math.abs(tick - landAt(spec, k)) > spec.tolerance) continue;
        state.caught[k] = true;
        member.hits += 1;
        state.good.push(j);
        return;
      }
      member.extra += 1;
      state.bad.push(j);
    });
  },

  publish(state, out) {
    const bits = (list) => list.reduce((mask, on, k) => mask | (on ? 1 << k : 0), 0);
    out.shared.tick = state.tick;
    out.shared.thrown = bits(state.thrown);
    out.shared.caught = bits(state.caught);
    state.members.forEach((member, j) => {
      out.player[j].hits = Math.min(255, member.hits);
      out.player[j].extra = Math.min(255, member.extra);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state) {
    const net = state.members.reduce((sum, member) => sum + member.hits - member.extra * 0.5, 0);
    return Math.max(0, Math.min(1, net / Math.max(1, state.roles)));
  },

  done: (state, spec) => state.tick > landAt(spec, spec.holders.length - 2) + spec.tolerance + 6,

  perfect(spec, tick, j) {
    const out = { act: 0, aim: 0 };
    for (let k = 0; k < spec.holders.length - 1; k++) {
      if (spec.holders[k] === j && tick >= throwAt(spec, k) - 8 && tick <= throwAt(spec, k) - 3) out.aim = spec.holders[k + 1] + 1;
      if (spec.holders[k + 1] === j && tick === landAt(spec, k)) out.act = 1;
    }
    return out;
  },
};
