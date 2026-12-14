// How Many Dancers: a number is shown and exactly that many of the cast dance; whoever danced sits the next round out.
export const ON_AT = 128;
const OFF_AT = 70;
const LINGER = 6;
const LEAD = 30;
const PERFECT = 220;
// By level: rounds, their length in ticks, the free ticks after a change, the largest share of the cast asked to dance.
const TABLE = [
  { rounds: 1, min: 180, max: 180, grace: 30, share: 0 },
  { rounds: 6, min: 110, max: 130, grace: 30, share: 0.34 },
  { rounds: 8, min: 90, max: 105, grace: 32, share: 0.5 },
  { rounds: 10, min: 78, max: 86, grace: 26, share: 0.6 },
];

export const roundAt = (spec, tick) => spec.rounds.findIndex((round) => tick >= round.from && tick < round.from + round.len);

const clamp = (value) => Math.max(0, Math.min(1, value));
const total = (state, spec) => clamp(state.hit / Math.max(1, spec.onTicks) - state.noise / Math.max(1, spec.offTicks));

export default {
  id: "how-many-dancers",
  category: "body",
  verb: "Dance by numbers",
  cast: "all",
  sensors: ["motion"],
  length: "medium",
  timeout: "score",
  signals: ["motion"],
  player: ["level", "on", "out"],
  shared: ["cursor", "round", "want", "count", "ok", "pct"],

  setup(rng, { level, cast = 1 }) {
    const row = TABLE[level];
    const seats = Array.from({ length: cast }, (_, j) => j);
    const rounds = [];
    let from = LEAD;
    let last = [];
    for (let i = 0; i < row.rounds; i++) {
      const free = seats.filter((j) => !last.includes(j));
      const most = Math.min(free.length, Math.max(1, Math.round(cast * row.share)));
      const want = most > 0 ? rng.int(1, most) : 0;
      // The plan is one way to get it right: the flawless cast follows it, the players never see it.
      const plan = rng.shuffle(free).slice(0, want);
      const len = rng.int(row.min, row.max);
      rounds.push({ want, plan, from, len });
      from += len;
      last = plan;
    }
    const judged = (dance) => rounds.filter((round) => round.want > 0 === dance).reduce((sum, round) => sum + round.len - row.grace, 0);
    return { level, grace: row.grace, rounds, total: from, onTicks: judged(true), offTicks: judged(false) };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, index: -1, hit: 0, noise: 0, right: 0, count: 0, ok: false,
      members: Array.from({ length: cast }, () => ({ level: 0, on: false, low: 0, danced: 0, out: false })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    state.members.forEach((member, j) => {
      member.level = Math.max(input[j]?.motion || 0, input[j]?.act ? 255 : 0);
      if (member.level >= ON_AT) { member.on = true; member.low = 0; }
      else if (member.level >= OFF_AT) member.low = 0;
      else if (++member.low >= LINGER) member.on = false;
    });
    const index = roundAt(spec, tick);
    const round = spec.rounds[index];
    state.index = index;
    state.count = state.members.filter((member) => member.on).length;
    state.ok = Boolean(round) && state.count === round.want && !state.members.some((member) => member.on && member.out);
    if (tick >= spec.total - 1) state.finished = true;
    if (!round) return;
    const into = tick - round.from;
    const judged = Math.max(1, round.len - spec.grace);
    state.beat = into === 0;
    if (into >= spec.grace) {
      if (state.ok) state.right += 1;
      if (round.want > 0 && state.ok) state.hit += 1;
      if (round.want === 0 && !state.ok) state.noise += 1;
      for (const member of state.members) if (member.on) member.danced += 1;
    }
    if (into !== round.len - 1) return;
    const everyone = state.members.map((_, j) => j);
    if (state.right >= judged * 0.7) { if (round.want > 0) state.good = everyone; } else state.bad = everyone;
    state.right = 0;
    for (const member of state.members) { member.out = member.danced >= judged * 0.4; member.danced = 0; }
    // A round nobody could get right crosses nobody out.
    const next = spec.rounds[index + 1];
    if (next && state.members.filter((member) => !member.out).length < next.want) for (const member of state.members) member.out = false;
  },

  publish(state, out) {
    const round = state.spec.rounds[state.index];
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    out.shared.round = state.index + 1;
    out.shared.want = round ? round.want : 0;
    out.shared.count = state.count;
    out.shared.ok = state.ok ? 1 : 0;
    out.shared.pct = Math.round(total(state, state.spec) * 100);
    state.members.forEach((member, j) => {
      out.player[j].level = member.level;
      out.player[j].on = member.on ? 1 : 0;
      out.player[j].out = member.out ? 1 : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: total,

  done: (state) => state.finished,

  perfect(spec, tick, j = 0) {
    const on = spec.rounds[roundAt(spec, tick)]?.plan.includes(j) ?? false;
    return { act: on ? 1 : 0, motion: on ? PERFECT : 0 };
  },
};
