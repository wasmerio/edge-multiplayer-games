// Fuse Box: every switch flips its own secret bulbs; the cast flips switches until the whole house is lit.
const LEAD = 20;
const GAP = 24;
const LOCK = 15;
const PAUSE = 36;
const SETTLE = 6;
// By level; level 0 is the practice: one house, one bulb per switch, two bulbs dark.
const HOUSES = [1, 1, 2, 2];
const SPARE = [0, 1, 2, 2];

const bits = (mask) => { let n = 0; for (let m = mask; m; m >>= 1) n += m & 1; return n; };
// Switches per performer: three or four alone, two as a pair, then one each.
export const hands = (cast, level) => (cast === 1 ? (level >= 2 ? 4 : 3) : cast === 2 ? 2 : 1);

// The smallest set of switches that lights everything, by trying them all.
function solve(wires, dark) {
  let best = 0;
  for (let set = 1; set < 1 << wires.length; set++) {
    const flipped = wires.reduce((mask, wire, g) => (set & (1 << g) ? mask ^ wire : mask), 0);
    if (flipped === dark && (!best || bits(set) < bits(best))) best = set;
  }
  return best;
}

function wire(rng, level, switches, bulbs) {
  const order = rng.shuffle(Array.from({ length: bulbs }, (_, b) => b));
  const wires = Array.from({ length: switches }, (_, g) => 1 << order[g]);
  if (level === 0) {
    const two = rng.int(0, switches - 1);
    wires[two] |= 1 << order[(two + 1) % switches];
    return wires;
  }
  for (let b = switches; b < bulbs; b++) wires[rng.int(0, switches - 1)] |= 1 << order[b];
  for (let g = 0; g < switches; g++) wires[g] |= 1 << order[(g + rng.int(1, switches - 1)) % switches];
  if (level === 3) wires[rng.int(0, switches - 1)] = (1 << bulbs) - 1;
  return wires;
}

function house(rng, level, switches) {
  const bulbs = switches + SPARE[level];
  const wires = wire(rng, level, switches, bulbs);
  let dark = 0;
  let answer = 0;
  for (let attempt = 0; attempt < 24 && (bits(dark) < 2 || bits(answer) < 2); attempt++) {
    dark = level === 0
      ? rng.shuffle(Array.from({ length: bulbs }, (_, b) => 1 << b)).slice(0, 2).reduce((a, b) => a | b, 0)
      : wires.reduce((mask, each) => (rng.next() < 0.5 ? mask ^ each : mask), 0);
    answer = solve(wires, dark);
  }
  if (!answer) { dark = wires[0] ^ wires[1]; answer = solve(wires, dark); }
  return { bulbs, wires, dark, answer, par: bits(answer) };
}

export default {
  id: "fuse-box",
  category: "brain",
  verb: "Light every bulb",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["flip"],
  player: ["count"],
  shared: ["house", "lit", "last", "age", "flips", "solved", "wait"],

  setup(rng, { level, cast }) {
    const per = hands(cast, level);
    const switches = per * cast;
    const houses = Array.from({ length: cast === 1 ? 1 : HOUSES[level] }, () => house(rng, level, switches));
    // The flawless plan: the answer's switches one by one, then a breath before the next house.
    const plan = [];
    let at = LEAD;
    houses.forEach((each) => {
      for (let g = 0; g < switches; g++) if (each.answer & (1 << g)) { plan.push({ at, j: Math.floor(g / per), k: g % per }); at += GAP; }
      at += PAUSE + GAP;
    });
    return { level, per, switches, houses, plan, allow: houses.reduce((sum, each) => sum + each.par, 0) };
  },

  start(spec, cast) {
    const first = spec.houses[0];
    return {
      house: 0, lit: ((1 << first.bulbs) - 1) ^ first.dark, last: 0, age: 255, flips: 0, solved: 0, wait: 0, good: [], beat: false,
      members: Array.from({ length: cast }, () => ({ seen: 0, lock: 0, count: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.beat = false;
    state.age = Math.min(255, state.age + 1);
    if (state.house >= spec.houses.length) return;
    if (state.wait > 0 && --state.wait === 0) {
      state.house += 1;
      state.last = 0;
      const next = spec.houses[state.house];
      if (!next) return;
      state.lit = ((1 << next.bulbs) - 1) ^ next.dark;
    }
    const now = spec.houses[state.house];
    state.members.forEach((member, j) => {
      member.lock = Math.max(0, member.lock - 1);
      const value = input[j]?.flip ?? 0;
      let k = -1;
      if (value !== member.seen) { member.seen = value; k = (value & 7) - 1; }
      else if (input[j]?.tap && spec.per === 1) k = 0;
      if (k < 0 || k >= spec.per || tick < SETTLE || state.wait > 0 || member.lock > 0) return;
      const g = j * spec.per + k;
      if (g >= spec.switches) return;
      const before = bits(state.lit);
      state.lit ^= now.wires[g];
      member.lock = LOCK;
      member.count = Math.min(255, member.count + 1);
      state.flips += 1;
      state.last = g + 1;
      state.age = 0;
      if (bits(state.lit) > before) state.good.push(j);
      if (state.lit === (1 << now.bulbs) - 1) { state.solved += 1; state.wait = PAUSE; state.beat = true; }
    });
  },

  publish(state, out) {
    out.shared.house = state.house;
    out.shared.lit = state.lit;
    out.shared.last = state.last;
    out.shared.age = state.age;
    out.shared.flips = Math.min(65535, state.flips);
    out.shared.solved = state.solved;
    out.shared.wait = state.wait;
    state.members.forEach((member, j) => { out.player[j].count = member.count; });
    for (const j of state.good) out.good(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const total = spec.houses.length;
    if (state.solved >= total) return Math.max(0.6, 1 - 0.1 * Math.max(0, state.flips - spec.allow));
    const now = spec.houses[Math.min(state.house, total - 1)];
    const dark = bits(now.dark);
    const relit = state.wait > 0 ? 0 : Math.max(0, dark - (now.bulbs - bits(state.lit))) / dark;
    return (0.45 * (state.solved + relit)) / total;
  },

  done: (state, spec) => state.house >= spec.houses.length,

  perfect(spec, tick, j) {
    const mine = spec.plan.filter((press) => press.j === j && press.at <= tick);
    if (!mine.length) return { act: 0, flip: 0 };
    return { act: 0, flip: (mine.length % 31) * 8 + mine[mine.length - 1].k + 1 };
  },
};
