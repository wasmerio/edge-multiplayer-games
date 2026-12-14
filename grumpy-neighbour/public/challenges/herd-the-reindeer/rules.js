// Herd the Reindeer: wave just behind a reindeer to walk it along the row into the stable.
const REACH = 1.7;
const DEAD = 0.15;
const MIN_AMT = 40;
const GRACE = 10;
const SLACK = 8;
// By level; level 0 is the trial: one reindeer, two places from the stable, time limited so that it ends by itself.
const COUNT = [1, 2, 3, 3];
const DWELL = [6, 6, 5, 5];
const CELLS = [8, 8, 8, 8];
const LIMIT = [240, 100000, 100000, 100000];
const WANDER = [0, 0, 0, 150];

const place = (spec, x) => (x * spec.cells) / 256 - 0.5;

function spaced(rng, free, count) {
  for (;;) {
    const picked = [];
    for (const cell of rng.shuffle(free)) if (picked.every((other) => Math.abs(other - cell) >= 2)) picked.push(cell);
    if (picked.length >= count) return picked.slice(0, count);
  }
}

const def = {
  id: "herd-the-reindeer",
  category: "body",
  verb: "Herd them home",
  cast: 1,
  sensors: ["motion"],
  length: "medium",
  timeout: "score",
  signals: ["x", "amt"],
  player: ["x", "amt"],
  shared: ["r0", "r1", "r2", "stabled"],

  setup(rng, { level }) {
    const cells = CELLS[level];
    const stable = rng.pick([0, cells - 1]);
    let starts;
    if (level === 0) starts = [stable === 0 ? 2 : cells - 3];
    else starts = spaced(rng, [...Array(cells).keys()].filter((cell) => Math.abs(cell - stable) >= 2), COUNT[level]);
    return { level, cells, stable, starts, hues: starts.map(() => rng.int(0, 359)), dwell: DWELL[level], limit: LIMIT[level], wander: WANDER[level] };
  },

  start(spec, cast) {
    return {
      tick: 0, stabled: 0, hopped: false, good: false,
      deer: spec.starts.map((cell) => ({ cell, done: false, dir: 0, charge: 0, idle: 0 })),
      members: Array.from({ length: cast }, () => ({ x: 0, amt: 0 })),
    };
  },

  step(state, spec, input) {
    state.hopped = false;
    state.good = false;
    state.tick += 1;
    state.members.forEach((member, j) => { member.x = input[j]?.x ?? 0; member.amt = input[j]?.amt ?? 0; });
    const points = state.members.filter((member) => member.amt >= MIN_AMT).map((member) => place(spec, member.x));
    const occupied = (cell) => state.deer.some((deer) => !deer.done && deer.cell === cell);
    for (const deer of state.deer) {
      if (deer.done) continue;
      let near = null;
      for (const point of points) {
        const gap = Math.abs(deer.cell - point);
        if (gap > DEAD && gap <= REACH && (near === null || gap < Math.abs(deer.cell - near))) near = point;
      }
      if (near !== null) {
        const dir = deer.cell > near ? 1 : -1;
        deer.charge = dir === deer.dir ? deer.charge + 1 : 1;
        deer.dir = dir;
        deer.idle = 0;
        if (deer.charge >= spec.dwell) {
          deer.charge = 0;
          const to = deer.cell + dir;
          if (to === spec.stable) { deer.cell = to; deer.done = true; state.stabled += 1; state.good = true; }
          else if (to >= 0 && to < spec.cells && !occupied(to)) { deer.cell = to; state.hopped = true; }
        }
        continue;
      }
      deer.idle += 1;
      if (deer.idle > GRACE) deer.charge = 0;
      if (spec.wander && deer.idle >= spec.wander) {
        deer.idle = 0;
        const to = deer.cell + (deer.cell > spec.stable ? 1 : -1);
        if (to >= 0 && to < spec.cells && !occupied(to)) deer.cell = to;
      }
    }
  },

  publish(state, out) {
    state.deer.forEach((deer, i) => { if (i < 3) out.shared[`r${i}`] = deer.cell * 2 + (deer.done ? 1 : 0); });
    out.shared.stabled = state.stabled;
    state.members.forEach((member, j) => { out.player[j].x = member.x; out.player[j].amt = member.amt; });
    if (state.good) out.good(0);
    if (state.hopped) out.beat();
  },

  score: (state) => state.stabled / Math.max(1, state.deer.length),

  done: (state, spec) => state.stabled >= state.deer.length || state.tick >= spec.limit,

  perfect(spec, tick) {
    let run = plans.get(spec);
    if (!run) { run = { state: def.start(spec, 1), plan: [], aim: null, lag: 0 }; plans.set(spec, run); }
    while (run.plan.length <= tick) {
      const lead = run.state.deer.filter((deer) => !deer.done).sort((a, b) => Math.abs(spec.stable - a.cell) - Math.abs(spec.stable - b.cell))[0];
      let sent = { x: 0, amt: 0 };
      if (lead) {
        const idx = run.state.deer.indexOf(lead);
        // After a hop the point stays put a moment longer, so a hop that comes a few ticks late is still pushed.
        if (run.aim && run.aim.idx === idx && run.aim.cell === lead.cell) run.lag = 0;
        else if (!run.aim || ++run.lag > SLACK) {
          const behind = lead.cell - Math.sign(spec.stable - lead.cell) * 0.8;
          run.aim = { idx, cell: lead.cell, x: Math.max(0, Math.min(255, Math.round(((behind + 0.5) * 256) / spec.cells))) };
          run.lag = 0;
        }
        sent = { x: run.aim.x, amt: 200 };
      }
      run.plan.push(sent);
      def.step(run.state, spec, [sent], run.plan.length - 1);
    }
    return { act: 0, ...run.plan[tick] };
  },
};

const plans = new WeakMap();
export default def;
