// Chestnuts Popping: the party's claps are the pops, and the pops in the last two seconds must stay inside a moving band.
const LEAD = 30;
const WINDOW = 60;
const MERGE = 6;
const LAG = 3;
// Claps in different devices within MERGE ticks are one pop. Spacing is in ticks between pops.
const SPACING = [20, 15, 12, 10];
const SLACK = [2, 1, 1, 1];
const SEGMENTS = [{ n: 1, len: 150 }, { n: 3, len: 150 }, { n: 4, len: 120 }, { n: 4, len: 150 }];

export default {
  id: "chestnuts-popping",
  category: "body",
  verb: "Clap to pop",
  cast: "all",
  sensors: ["level"],
  length: "medium",
  timeout: "score",
  signals: ["claps"],
  player: ["pops", "since"],
  shared: ["cursor", "lo", "hi", "count"],

  setup(rng, { level }) {
    const { n, len } = SEGMENTS[level];
    const segs = [];
    let last = -1;
    for (let i = 0; i < n; i++) {
      let pace = level === 0 ? rng.int(14, 18) : rng.pick(SPACING);
      while (level > 0 && pace === last) pace = rng.pick(SPACING);
      segs.push({ from: LEAD + i * len, len, from_pace: level === 3 && i > 0 ? last : pace, pace });
      last = pace;
    }
    const total = LEAD + n * len;
    const presses = [];
    let at = LEAD;
    for (const seg of segs) {
      while (at < seg.from + seg.len) {
        presses.push(Math.round(at));
        at += seg.from_pace + (seg.pace - seg.from_pace) * ((at - seg.from) / seg.len);
      }
    }
    return { level, slack: SLACK[level], segs, presses, total, warm: LEAD + WINDOW + 2 * LAG };
  },

  start(spec, cast) {
    return {
      members: Array.from({ length: cast }, () => ({ prev: null, pops: 0, since: 255 })),
      pops: [], last: -99, count: 0, lo: 0, hi: 0, tick: 0, hit: 0,
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.beat = spec.segs.some((seg) => seg.from === tick);
    let popper = -1;
    state.members.forEach((member, j) => {
      member.since = Math.min(255, member.since + 1);
      const value = input[j]?.claps || 0;
      const clapped = (member.prev !== null && ((value - member.prev) & 255) > 0) || Boolean(input[j]?.tap);
      member.prev = value;
      if (clapped && popper < 0) popper = j;
    });
    if (popper >= 0 && tick - state.last > MERGE) {
      state.last = tick;
      state.pops.push(tick);
      state.members[popper].pops = Math.min(255, state.members[popper].pops + 1);
      state.members[popper].since = 0;
      state.good.push(popper);
    }
    state.pops = state.pops.filter((at) => at > tick - WINDOW);
    state.count = state.pops.length;
    const expected = spec.presses.filter((at) => at > tick - WINDOW - LAG && at <= tick - LAG).length;
    state.lo = Math.max(0, expected - spec.slack);
    state.hi = expected + spec.slack;
    if (tick >= spec.warm && state.count >= state.lo && state.count <= state.hi) state.hit += 1;
    if (tick >= spec.warm && popper >= 0 && state.count > state.hi) state.bad.push(popper);
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = state.tick;
    out.shared.lo = state.lo;
    out.shared.hi = state.hi;
    out.shared.count = state.count;
    state.members.forEach((member, j) => {
      out.player[j].pops = member.pops;
      out.player[j].since = member.since;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => Math.min(1, state.hit / Math.max(1, spec.total - spec.warm)),

  done: (state) => state.finished,

  perfect: (spec, tick, j) => ({ act: j === 0 && spec.presses.includes(tick) ? 1 : 0 }),
};
