// Sing or Dance: two lanes at once, one for the voice and one for the body, each with its own gold stretches.
export const ON_AT = 128;
export const SING = 1;
export const DANCE = 2;
export const BOTH = 3;
export const FREEZE = 0;
const LANES = [SING, DANCE];
const PERFECT = 220;
// The last ticks of a stretch are free, as the first ones are: nobody stops in no time.
const TAIL = 2;
// By level; level 0 is the practice: sing for three seconds, then dance for three.
const TABLE = [
  { rounds: 1, min: 84, max: 96, lead: 30, grace: 12 },
  { rounds: 3, min: 60, max: 84, lead: 45, grace: 10 },
  { rounds: 3, min: 42, max: 60, lead: 45, grace: 9 },
  { rounds: 4, min: 40, max: 52, lead: 45, grace: 15 },
];

// One round of stretches: apart at level 1, overlapping by half at level 2, all four mixed at level 3.
function round(rng, level, last) {
  if (level === 0) return [SING, DANCE];
  if (level === 3) {
    const mixed = rng.shuffle([SING, DANCE, BOTH, FREEZE]);
    if (mixed[0] === last) mixed.push(mixed.shift());
    return mixed;
  }
  const [first, second] = rng.shuffle([SING, DANCE]);
  return level === 1 ? [first, second, FREEZE] : [first, BOTH, second, FREEZE];
}

export function partAt(spec, tick) {
  for (let index = 0; index < spec.parts.length; index++) {
    const part = spec.parts[index];
    if (tick < part.from + part.len) return { index, part, into: tick - part.from };
  }
  return null;
}

const lane = (member, spec, k) => member.hit[k] / Math.max(1, spec.on[k]) - member.noise[k] / Math.max(1, spec.off[k]);
const each = (member, spec) => Math.max(0, Math.min(1, lane(member, spec, 0), lane(member, spec, 1)));

export default {
  id: "sing-or-dance",
  category: "voice",
  verb: "Sing or dance",
  cast: "all",
  sensors: ["level", "motion"],
  length: "medium",
  timeout: "score",
  signals: ["level", "motion"],
  player: ["level", "motion", "pct"],
  shared: ["cursor", "mix"],

  setup(rng, { level }) {
    const { rounds, min, max, lead, grace } = TABLE[level];
    const parts = [{ mix: FREEZE, len: lead, from: 0 }];
    for (let r = 0; r < rounds; r++) {
      for (const mix of round(rng, level, parts[parts.length - 1].mix)) {
        const last = parts[parts.length - 1];
        parts.push({ mix, len: rng.int(min, max), from: last.from + last.len });
      }
    }
    const judged = (bit, on) => parts.reduce((sum, part) => sum + (Boolean(part.mix & bit) === on ? Math.max(0, part.len - grace - TAIL) : 0), 0);
    const end = parts[parts.length - 1];
    return { level, grace, parts, total: end.from + end.len, on: LANES.map((bit) => judged(bit, true)), off: LANES.map((bit) => judged(bit, false)) };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, mix: FREEZE,
      members: Array.from({ length: cast }, () => ({ now: [0, 0], hit: [0, 0], noise: [0, 0], part: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    const at = partAt(spec, tick);
    if (!at) { state.finished = true; state.mix = FREEZE; return; }
    const { part, into } = at;
    state.mix = part.mix;
    state.beat = into === 0 && at.index > 0;
    const judged = into >= spec.grace && into < part.len - TAIL;
    const span = Math.max(1, part.len - spec.grace - TAIL);
    state.members.forEach((member, j) => {
      const sent = input[j] ?? {};
      // The button stands in for a missing sensor: held, it does what the sign says, and it breaks a freeze.
      const stand = (bit) => (sent.act && (part.mix & bit || part.mix === FREEZE) ? 255 : 0);
      member.now = [Math.max(sent.level || 0, stand(SING)), Math.max(sent.motion || 0, stand(DANCE))];
      if (into === 0) member.part = 0;
      if (judged) {
        let right = true;
        LANES.forEach((bit, k) => {
          const high = member.now[k] >= ON_AT;
          const wanted = Boolean(part.mix & bit);
          if (high && wanted) member.hit[k] += 1;
          if (high && !wanted) member.noise[k] += 1;
          if (high !== wanted) right = false;
        });
        if (right) member.part += 1;
      }
      if (into !== part.len - 1 || at.index === 0) return;
      if (member.part < span * 0.7) state.bad.push(j);
      else if (part.mix !== FREEZE) state.good.push(j);
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    out.shared.mix = state.mix;
    state.members.forEach((member, j) => {
      out.player[j].level = Math.min(255, member.now[0]);
      out.player[j].motion = Math.min(255, member.now[1]);
      out.player[j].pct = Math.round(each(member, state.spec) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + each(member, spec), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const mix = partAt(spec, tick)?.part.mix ?? FREEZE;
    return { act: mix ? 1 : 0, level: mix & SING ? PERFECT : 0, motion: mix & DANCE ? PERFECT : 0 };
  },
};
