// Something Red: the neighbour asks for a colour, the cast holds something of that colour close to the camera.
const LEAD = 45;
const SETTLE = 8;
const HOLD = 30;
const MARGIN = 40;
const TAIL = 20;
const SHOWN = 230;
// The least share a colour must reach: alone, and as one of two shown together.
const FLOOR = [85, 60];
// By level: how many colours are asked, how many ticks each stays, and whether one asks for two together.
const TABLE = [
  { asks: 1, min: 170, max: 185, pair: false },
  { asks: 2, min: 270, max: 330, pair: false },
  { asks: 3, min: 240, max: 300, pair: false },
  { asks: 4, min: 210, max: 270, pair: true },
];
export const NAMES = ["red", "green", "blue"];
const ALL = [0, 1, 2];

// Which colour is asked at a tick, and how far into its stay; null in the lead-in and after the last.
export function askAt(spec, tick) {
  for (let index = 0; index < spec.asks.length; index++) {
    const ask = spec.asks[index];
    if (tick < ask.from + ask.len) return tick < ask.from ? null : { index, ask, into: tick - ask.from };
  }
  return null;
}

const got = (mask) => [0, 1, 2, 3].filter((i) => (mask >> i) & 1).length;

export default {
  id: "something-red",
  category: "body",
  verb: "Show that colour",
  cast: "all",
  sensors: ["motion"],
  length: "long",
  timeout: "score",
  signals: NAMES,
  player: ["fill", "mask", "lit", "near"],
  shared: ["ask", "phase", "cursor"],

  setup(rng, { level }) {
    const row = TABLE[level];
    const pairAt = row.pair ? rng.int(1, row.asks - 1) : -1;
    const asks = [];
    let from = LEAD;
    let last = -1;
    for (let i = 0; i < row.asks; i++) {
      const first = rng.pick(ALL.filter((c) => c !== last));
      const need = i === pairAt ? [first, rng.pick(ALL.filter((c) => c !== first))].sort() : [first];
      const len = rng.int(row.min, row.max);
      asks.push({ need, any: level === 0, from, len });
      last = first;
      from += len;
    }
    return { level, asks, total: from };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, index: 0, phase: 0, tail: 0,
      members: Array.from({ length: cast }, () => ({ sum: [0, 0, 0], n: 0, fresh: false, hold: 0, mask: 0, lit: 0, near: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    if (tick < LEAD) {
      // The lead-in measures what the camera sees with nothing held up.
      if (tick >= SETTLE) state.members.forEach((member, j) => { NAMES.forEach((name, c) => { member.sum[c] += input[j]?.[name] || 0; }); member.n += 1; });
      return;
    }
    const at = askAt(spec, tick);
    if (!at) { state.phase = 2; state.finished = true; return; }
    const { index, ask, into } = at;
    state.phase = 1;
    state.index = index;
    state.beat = into === 0;
    const wanted = ask.any ? ALL : ask.need;
    const floor = FLOOR[ask.need.length - 1];
    let all = true;
    state.members.forEach((member, j) => {
      const sent = input[j] || {};
      if (into === 0) { member.hold = 0; member.fresh = false; }
      // The button stands in for a camera, but only a press made after the colour was asked.
      member.fresh = Boolean(sent.act) && (member.fresh || Boolean(sent.tap));
      const parts = wanted.map((c) => (member.fresh ? 1 : Math.min(1, (sent[NAMES[c]] || 0) / Math.max(floor, member.sum[c] / Math.max(1, member.n) + MARGIN))));
      member.near = ask.any ? Math.max(...parts) : Math.min(...parts);
      member.lit = wanted.reduce((bits, c, k) => bits | (parts[k] >= 1 ? 1 << c : 0), 0);
      if (!((member.mask >> index) & 1)) {
        member.hold = member.near >= 1 ? member.hold + 1 : Math.max(0, member.hold - 2);
        if (member.hold >= HOLD) { member.mask |= 1 << index; state.good.push(j); }
        else if (into === ask.len - 1) state.bad.push(j);
      }
      if (!((member.mask >> index) & 1)) all = false;
    });
    if (index === spec.asks.length - 1 && all) state.tail += 1;
    if (state.tail >= TAIL || tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.ask = state.index;
    out.shared.phase = state.phase;
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    state.members.forEach((member, j) => {
      out.player[j].fill = (member.mask >> state.index) & 1 ? 255 : Math.round((255 * Math.min(HOLD, member.hold)) / HOLD);
      out.player[j].mask = member.mask;
      out.player[j].lit = member.lit;
      out.player[j].near = Math.round(member.near * 255);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + got(member.mask) / spec.asks.length, 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const sent = { act: 0, red: 0, green: 0, blue: 0 };
    const at = askAt(spec, tick);
    if (!at || at.into < 6 || at.into >= at.ask.len - 12) return sent;
    for (const c of at.ask.need) sent[NAMES[c]] = SHOWN;
    sent.act = at.into >= 10 ? 1 : 0;
    return sent;
  },
};
