// Snowball Lob: a tin can slides along the fence; a snowball takes a second to fly, so aim where the can will be.
const LEAD = 20;
const FLIGHT = 30;
const LATE = 2;
// By level; level 0 is the practice: two slow cans and a wide target.
const CANS = [2, 7, 8, 9];
const SPAN = [100, 90, 85, 80];
const SPEED = [0.008, 0.009, 0.011, 0.01];
const HALF = [0.14, 0.11, 0.09, 0.08];
const SWAY = [0, 0, 0, 0.06];

// Where the can is on the fence (0 to 1), `s` ticks after it came on. It bounces off both ends.
export function canAt(can, s) {
  const raw = can.x0 + can.dir * can.v * s + can.sway * Math.sin(can.phase + 0.06 * s);
  const wrapped = ((raw % 2) + 2) % 2;
  return wrapped > 1 ? 2 - wrapped : wrapped;
}

// Which can is up at a tick, or -1.
export const canIndex = (spec, tick) => (tick < LEAD || tick >= spec.end ? -1 : Math.floor((tick - LEAD) / spec.span));

// How well a snowball landing at `place` hits: full within the can's half width, nothing two half widths away.
const hitScore = (spec, place, can, s) => Math.max(0, Math.min(1, 2 - Math.abs(place - canAt(can, s + FLIGHT)) / spec.half));

export default {
  id: "snowball-lob",
  category: "fingers",
  verb: "Lob it ahead",
  cast: "all",
  scales: true,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["aim", "throw"],
  player: ["shots", "last", "aim", "age"],
  shared: ["now"],

  setup(rng, { level }) {
    const cans = [];
    for (let i = 0; i < CANS[level]; i++) {
      cans.push({
        x0: rng.int(15, 85) / 100,
        dir: rng.pick([-1, 1]),
        v: (SPEED[level] * rng.int(90, 110)) / 100,
        sway: SWAY[level],
        phase: rng.int(0, 60) / 10,
      });
    }
    return { level, cans, span: SPAN[level], half: HALF[level], end: LEAD + CANS[level] * SPAN[level], guide: level === 0 };
  },

  start(spec, cast) {
    return {
      tick: 0,
      members: Array.from({ length: cast }, () => ({ seen: 0, shots: 0, last: 0, aim: 0, since: 255, got: spec.cans.map(() => -1) })),
      good: [], bad: [],
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    const index = canIndex(spec, tick);
    state.members.forEach((member, j) => {
      member.since = Math.min(255, member.since + 1);
      const throwing = input[j]?.throw ?? 0;
      if (throwing === member.seen) return;
      member.seen = throwing;
      if (index < 0 || member.got[index] >= 0) return;
      const place = (input[j].aim ?? 0) / 255;
      const got = hitScore(spec, place, spec.cans[index], tick - LEAD - index * spec.span);
      member.got[index] = got;
      member.shots += 1;
      member.last = Math.round(got * 255);
      member.aim = input[j].aim ?? 0;
      member.since = 0;
      (got >= 0.5 ? state.good : state.bad).push(j);
    });
  },

  publish(state, out) {
    out.shared.now = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].shots = member.shots;
      out.player[j].last = member.last;
      out.player[j].aim = member.aim;
      out.player[j].age = member.since;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => member.got.reduce((sum, got) => sum + Math.max(0, got), 0) / spec.cans.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state, spec) => state.tick >= spec.end,

  // Every can is thrown at 20 ticks after it comes on, aimed where it will be one flight later.
  perfect(spec, tick) {
    const index = Math.min(spec.cans.length - 1, Math.max(0, Math.floor((tick - LEAD) / spec.span)));
    const first = LEAD + index * spec.span + 20;
    const thrown = Math.max(0, Math.min(spec.cans.length, index + (tick >= first ? 1 : 0)));
    const aim = Math.round(255 * canAt(spec.cans[index], first - LEAD - index * spec.span + LATE + FLIGHT));
    return { act: tick === first ? 1 : 0, aim, throw: thrown };
  },
};
