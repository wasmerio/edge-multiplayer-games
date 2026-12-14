// Sort the Mail: one shared pile of numbered envelopes, tapped lowest first, or highest first when the sign says so.
const LEAD = 20;
const GAP = 20;
const AHEAD = 6;
const TRIAL_END = 240;
const WRONG_COST = 0.5;
const SLACK = 1.15;

const span = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
// Every number of that many places made of these digits: numbers that look alike.
const mix = (digits, places) => (places === 0 ? [0] : mix(digits, places - 1).flatMap((n) => digits.map((d) => n * 10 + d)));
const POOLS = { one: [1, 2, 3], small: span(1, 30), big: span(10, 99), twins: mix([1, 6, 7, 8, 9], 2), huge: span(100, 999), triplets: mix([6, 8, 9], 3) };
// By level, the piles: how many envelopes, which numbers, and 1 when the highest goes first. Level 0 is the practice.
const PILES = [
  [[3, "one", 0]],
  [[5, "small", 0], [5, "small", 0]],
  [[5, "big", 0], [5, "twins", 0], [5, "big", 1]],
  [[6, "twins", 0], [6, "huge", 1], [6, "triplets", 1]],
];

// The pile that holds the envelope at this place of the order; the last pile once all are taken.
export const pileAt = (spec, next) => spec.piles.find((pile) => next < pile.end) ?? spec.piles[spec.piles.length - 1];

function take(state, spec, j) {
  state.next += 1;
  state.right += 1;
  state.members[j].got += 1;
  state.good.push(j);
  if (spec.piles.some((pile) => pile.end === state.next)) state.beat = true;
}

function miss(state, j) {
  state.wrong += 1;
  state.members[j].miss += 1;
  state.bad.push(j);
}

export default {
  id: "sort-the-mail",
  category: "fingers",
  verb: "Sort the mail",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick", "count"],
  player: ["got", "miss"],
  shared: ["next", "right", "wrong"],

  setup(rng, { level, cast }) {
    const piles = [];
    const order = [];
    for (const [size, kind, desc] of PILES[level]) {
      const from = order.length + 1;
      const nums = rng.shuffle(POOLS[kind]).slice(0, size);
      const ranked = nums.map((n, i) => ({ n, id: from + i })).sort((a, b) => (desc ? b.n - a.n : a.n - b.n));
      order.push(...ranked.map((each) => each.id));
      // An envelope's id is `from` plus its place in `nums`; `order` lists the ids as they must be tapped.
      piles.push({ from, nums, desc, end: order.length });
    }
    return { level, cast, piles, order, total: order.length };
  },

  start(spec, cast) {
    return {
      clock: 0, next: 0, right: 0, wrong: 0, wait: [], good: [], bad: [], beat: false, finished: false,
      members: Array.from({ length: cast }, () => ({ count: 0, got: 0, miss: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.members.forEach((member, j) => {
      const count = input[j]?.count || 0;
      if (count === member.count) return;
      member.count = count;
      const at = spec.order.indexOf(input[j]?.pick || 0);
      // Already taken, by this tap's owner or by somebody faster: no harm done.
      if (at < state.next) return;
      if (at === state.next) take(state, spec, j);
      else if (at === state.next + 1) state.wait.push({ at, j, until: tick + AHEAD });
      else miss(state, j);
    });
    // A tap one ahead waits a moment for the tap before it, which may still be on its way.
    state.wait = state.wait.filter((held) => {
      if (held.at < state.next) return false;
      if (held.at === state.next) { take(state, spec, held.j); return false; }
      if (tick >= held.until) { miss(state, held.j); return false; }
      return true;
    });
    if (!state.finished) state.clock = tick;
    state.finished = state.next >= spec.total || (spec.level === 0 && tick >= TRIAL_END);
  },

  publish(state, out) {
    out.shared.next = state.next;
    out.shared.right = state.right;
    out.shared.wrong = Math.min(65535, state.wrong);
    state.members.forEach((member, j) => {
      out.player[j].got = Math.min(255, member.got);
      out.player[j].miss = Math.min(255, member.miss);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  // Slow sorting is paid for: full marks need roughly the flawless pace.
  score(state, spec) {
    const base = Math.max(0, (state.right - state.wrong * WRONG_COST) / spec.total);
    const pace = Math.min(1, (LEAD + spec.total * GAP * SLACK) / Math.max(1, state.clock));
    return Math.min(1, base * (spec.level === 0 ? 1 : pace));
  },

  done: (state) => state.finished,

  // Everyone taps the same next envelope: the host takes the first tap and lets the others pass.
  perfect(spec, tick) {
    if (tick < LEAD) return { pick: 0, count: 0 };
    const k = Math.min(spec.total - 1, Math.floor((tick - LEAD) / GAP));
    return { pick: spec.order[k], count: k + 1 };
  },
};
