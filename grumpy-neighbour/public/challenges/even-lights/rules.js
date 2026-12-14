// Even Lights: a line crosses a string once, each tap hangs a light there, and the lights must end up evenly spaced.
export const LEAD = 18;
export const GLOW = 18;
const MOST = 20;
// By level; level 0 is the practice: one slow string of three, with rings where the lights belong.
const STRINGS = [1, 2, 3, 3];
const LIGHTS = [[3], [3, 4], [4, 5], [5, 6, 7]];
const SPANS = [[114, 126], [108, 124], [100, 112], [98, 110]];
const TOLERANCE = [8, 6, 5, 4];

// Where a challenge tick falls: which string, and waiting (0), crossing (1), lit up (2) or over (3).
export function locate(spec, tick) {
  let start = 0;
  for (let index = 0; index < spec.strings.length; index++) {
    const span = spec.strings[index].span;
    const at = tick - start;
    if (at < LEAD) return { index, phase: 0, cursor: 0, span };
    if (at < LEAD + span) return { index, phase: 1, cursor: at - LEAD, span };
    if (at < LEAD + span + GLOW) return { index, phase: 2, cursor: span, span };
    start += LEAD + span + GLOW;
  }
  return { index: spec.strings.length, phase: 3, cursor: 0, span: 0 };
}

// How even a string is: each place takes its nearest light, and every light too many or too few costs.
function grade(spec, string, member) {
  const fade = Math.max(4, Math.round(string.span / string.places.length / 2) - spec.tolerance);
  let sum = 0;
  for (const spot of string.places) {
    const off = member.lights.reduce((best, light) => Math.min(best, Math.abs(light - spot)), 999);
    sum += Math.max(0, Math.min(1, 1 - (off - spec.tolerance) / fade));
  }
  return sum / Math.max(string.places.length, member.count);
}

export default {
  id: "even-lights",
  category: "fingers",
  verb: "Hang the lights evenly",
  cast: 1,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: [],
  player: ["count", "last", "grade", "total"],
  shared: ["string", "phase", "cursor", "span"],

  setup(rng, { level }) {
    const strings = [];
    for (let s = 0; s < STRINGS[level]; s++) {
      const lights = rng.pick(LIGHTS[level]);
      const span = rng.int(SPANS[level][0], SPANS[level][1]);
      // Light k of n belongs in the middle of the k-th equal part.
      const places = Array.from({ length: lights }, (_, k) => Math.round((span * (2 * k + 1)) / (2 * lights)));
      strings.push({ span, places });
    }
    return { level, tolerance: TOLERANCE[level], rings: level === 0, strings };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      members: Array.from({ length: cast }, () => ({ string: -1, lights: [], count: 0, grades: spec.strings.map(() => 0) })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const at = locate(spec, tick);
    state.beat = at.phase === 2 && state.at.phase === 1;
    state.at = at;
    if (at.phase === 3) { state.finished = true; return; }
    const string = spec.strings[at.index];
    state.members.forEach((member, j) => {
      if (member.string !== at.index) { member.string = at.index; member.lights = []; member.count = 0; }
      if (at.phase !== 1 || !input[j]?.tap) return;
      member.count += 1;
      if (member.lights.length < MOST) member.lights.push(at.cursor);
      member.grades[at.index] = grade(spec, string, member);
      const near = string.places.some((spot) => Math.abs(spot - at.cursor) <= spec.tolerance + 2);
      (near && member.count <= string.places.length ? state.good : state.bad).push(j);
    });
  },

  publish(state, out) {
    out.shared.string = state.at.index;
    out.shared.phase = state.at.phase;
    out.shared.cursor = state.at.cursor;
    out.shared.span = state.at.span;
    state.members.forEach((member, j) => {
      out.player[j].count = Math.min(255, member.count);
      out.player[j].last = member.lights.length ? member.lights[member.lights.length - 1] : 0;
      out.player[j].grade = Math.round((member.grades[member.string] ?? 0) * 100);
      out.player[j].total = Math.round((member.grades.reduce((sum, value) => sum + value, 0) / member.grades.length) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state) {
    const each = state.members.map((member) => member.grades.reduce((sum, value) => sum + value, 0) / member.grades.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    let start = 0;
    for (const string of spec.strings) {
      if (string.places.some((spot) => tick === start + LEAD + spot)) return { act: 1 };
      start += LEAD + string.span + GLOW;
    }
    return { act: 0 };
  },
};
