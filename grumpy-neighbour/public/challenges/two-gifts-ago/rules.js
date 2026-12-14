// Two Gifts Ago: gifts come one at a time, and the cast presses when a gift matches the one two before it.
const LEAD = 12;
export const KINDS = 4;
// How long before its slot ends a gift is put away, so that two alike in a row read as two.
export const GAP = 6;
const PRESS_AT = 8;
// By level; level 0 is the practice: five slow gifts with one repeat.
const GIFTS = [5, 16, 20, 24];
const SPAN = [40, 36, 32, 30];
const REPEATS = [1, 5, 7, 9];
const TRAPS = [0, 0, 4, 7];

// Where a challenge tick falls: which gift, and how far into its slot. Before the first gift the index is -1.
export function locate(spec, tick) {
  if (tick < LEAD) return { index: -1, at: 0 };
  const index = Math.floor((tick - LEAD) / spec.span);
  return index >= spec.kinds.length ? { index: spec.kinds.length, at: 0 } : { index, at: (tick - LEAD) % spec.span };
}

export const repeats = (spec, index) => index >= 2 && spec.kinds[index] === spec.kinds[index - 2];

export default {
  id: "two-gifts-ago",
  category: "brain",
  verb: "Spot the repeat",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["hits", "slips", "missed", "mark"],
  shared: ["clock"],

  setup(rng, { level }) {
    const count = GIFTS[level];
    const order = rng.shuffle(Array.from({ length: count - 2 }, (_, i) => i + 2));
    const same = new Set(order.slice(0, REPEATS[level]));
    const trap = new Set(order.slice(REPEATS[level], REPEATS[level] + TRAPS[level]));
    const kinds = [];
    for (let i = 0; i < count; i++) {
      const two = kinds[i - 2];
      const one = kinds[i - 1];
      if (same.has(i)) kinds.push(two);
      else if (trap.has(i) && one !== two) kinds.push(one);
      else kinds.push(rng.pick([0, 1, 2, 3].filter((kind) => kind !== two && kind !== one)));
    }
    return { level, span: SPAN[level], kinds, ghost: level === 0, alike: level === 3, total: kinds.filter((_, i) => i >= 2 && kinds[i] === kinds[i - 2]).length };
  },

  start(spec, cast) {
    return {
      tick: 0, finished: false, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ hits: 0, slips: 0, missed: 0, pressed: -1, mark: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    const { index, at } = locate(spec, tick);
    state.beat = index >= 0 && index < spec.kinds.length && at === 0;
    if (index >= spec.kinds.length) state.finished = true;
    state.members.forEach((member, j) => {
      if (at === 0 && index >= 1) {
        if (repeats(spec, index - 1) && member.pressed !== index - 1) member.missed += 1;
        member.mark = 0;
      }
      // The first two gifts cannot repeat: a press on them, such as the one that said ready, costs nothing.
      if (index < 2 || index >= spec.kinds.length || member.pressed === index || !input[j]?.tap) return;
      member.pressed = index;
      if (repeats(spec, index)) { member.hits += 1; member.mark = 1; state.good.push(j); }
      else { member.slips += 1; member.mark = 2; state.bad.push(j); }
    });
  },

  publish(state, out) {
    out.shared.clock = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].hits = member.hits;
      out.player[j].slips = Math.min(255, member.slips);
      out.player[j].missed = member.missed;
      out.player[j].mark = member.mark;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, (member.hits - member.slips / 2) /Math.max(1, spec.total))));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const { index, at } = locate(spec, tick);
    return { act: index >= 0 && index < spec.kinds.length && repeats(spec, index) && at === PRESS_AT ? 1 : 0 };
  },
};
