// Delivery Route: directions show one by one from a start house; the cast taps the house where the route ends.
const LEAD = 30;
const REVEAL = 20;
const WAIT = 8;
// By level; level 0 is the trial: a row of three houses and one step to the right.
const GRID = [[3, 1], [4, 3], [5, 3], [5, 4]];
const STEPS = [1, 3, 4, 6];
const SHOW = [60, 45, 36, 28];
const ASK = [120, 90, 90, 72];
const ROUTES = [1, 3, 3, 3];
// Clockwise, so one more is a turn to the right.
export const DIRS = [{ name: "RIGHT", dx: 1, dy: 0 }, { name: "DOWN", dx: 0, dy: 1 }, { name: "LEFT", dx: -1, dy: 0 }, { name: "UP", dx: 0, dy: -1 }];
const TURN = ["", "RIGHT, ", "", "LEFT, "];

// Where a challenge tick falls: which route, and 0 look, 1 directions, 2 tap, 3 the answer shown.
export function locate(spec, tick) {
  const index = Math.floor(tick / spec.span);
  if (index >= spec.routes.length) return { index, phase: 3, step: 0, left: 0 };
  const t = tick - index * spec.span;
  const shown = LEAD + spec.steps * spec.show;
  if (t < LEAD) return { index, phase: 0, step: 0, left: LEAD - t };
  if (t < shown) return { index, phase: 1, step: Math.floor((t - LEAD) / spec.show), left: shown - t };
  if (t < shown + spec.ask) return { index, phase: 2, step: spec.steps, left: shown + spec.ask - t };
  return { index, phase: 3, step: spec.steps, left: spec.span - t };
}

// Tenths of a point for a tapped house: the end house 10, one next to it 4.
function worth(spec, route, cell) {
  if (cell >= spec.cols * spec.rows) return 0;
  const far = Math.abs((cell % spec.cols) - (route.end % spec.cols)) + Math.abs(Math.floor(cell / spec.cols) - Math.floor(route.end / spec.cols));
  return far === 0 ? 10 : far === 1 ? 4 : 0;
}

export default {
  id: "delivery-route",
  category: "brain",
  verb: "Find the last house",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["house", "taps"],
  player: ["pick", "points"],
  shared: ["route", "phase", "step", "left"],

  setup(rng, { level }) {
    const [cols, rows] = GRID[level];
    const routes = [];
    for (let r = 0; r < ROUTES[level]; r++) {
      let x = rng.int(0, level ? cols - 1 : 1);
      let y = rng.int(0, rows - 1);
      const start = y * cols + x;
      const face = level === 3 ? rng.int(0, 3) : -1;
      let last = face;
      const steps = [];
      for (let s = 0; s < STEPS[level]; s++) {
        const room = (d) => (DIRS[d].dx > 0 ? cols - 1 - x : DIRS[d].dx < 0 ? x : DIRS[d].dy > 0 ? rows - 1 - y : y);
        const open = [0, 1, 2, 3].filter((d) => room(d) > 0 && (last < 0 || (d !== (last + 2) % 4 && (level === 3 || d !== last))));
        const d = level ? rng.pick(open) : 0;
        const n = level ? rng.int(1, Math.min(room(d), level === 1 ? 2 : 3)) : 1;
        const text = level === 3 ? `${TURN[(d - last + 4) % 4]}${n} AHEAD` : `${n} ${DIRS[d].name}`;
        steps.push({ d, n, text });
        x += DIRS[d].dx * n;
        y += DIRS[d].dy * n;
        last = d;
      }
      routes.push({ start, face, steps, end: y * cols + x });
    }
    const span = LEAD + STEPS[level] * SHOW[level] + ASK[level] + REVEAL;
    return { level, cols, rows, steps: STEPS[level], show: SHOW[level], ask: ASK[level], span, routes };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      members: Array.from({ length: cast }, () => ({ seen: 0, route: -1, pick: 0, points: 0 })),
      good: [], bad: [], beat: false, rest: 0, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const at = locate(spec, tick);
    state.beat = at.phase === 1 && (at.step !== state.at.step || state.at.phase !== 1);
    state.at = at;
    if (at.index >= spec.routes.length) { state.finished = true; return; }
    const route = spec.routes[at.index];
    state.members.forEach((member, j) => {
      const taps = input[j]?.taps || 0;
      const fresh = taps !== member.seen;
      member.seen = taps;
      if (member.route !== at.index) { member.route = at.index; member.pick = 0; }
      const house = input[j]?.house || 0;
      if (at.phase !== 2 || member.pick || !fresh || !house) return;
      member.pick = house;
      const gain = worth(spec, route, house - 1);
      member.points += gain;
      (gain === 10 ? state.good : state.bad).push(j);
    });
    // The last route needs no waiting once everyone has tapped.
    if (at.index === spec.routes.length - 1 && state.members.every((member) => member.pick)) state.rest += 1;
    if (state.rest >= REVEAL) state.finished = true;
  },

  publish(state, out) {
    out.shared.route = state.at.index;
    out.shared.phase = state.at.phase;
    out.shared.step = state.at.step;
    out.shared.left = state.at.left;
    state.members.forEach((member, j) => {
      out.player[j].pick = member.pick;
      out.player[j].points = member.points;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + member.points, 0) / (10 * spec.routes.length * Math.max(1, state.members.length)),

  done: (state) => state.finished,

  // A flawless player taps the end house a moment after the last direction.
  perfect(spec, tick) {
    let taps = 0;
    let house = 0;
    spec.routes.forEach((route, index) => {
      if (tick < index * spec.span + LEAD + spec.steps * spec.show + WAIT) return;
      taps += 1;
      house = route.end + 1;
    });
    return { act: 0, house, taps };
  },
};
