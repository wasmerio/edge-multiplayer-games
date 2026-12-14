// Follow the Robin: a robin glides along a branch, the cast keeps a pointer on the rail right below it.
export const LEAD = 30;
const BACK = 8;
const SLACK = 0.92;
const EDGE = 8;
const SHORTEST = 70;
// By level; level 0 is the practice: one slow glide from one end of the branch to the other.
const REACH = [36, 28, 22, 17];
const TOTAL = [180, 360, 390, 420];
// Glide speeds, in places per ten ticks.
const SPEEDS = [[15], [14, 18, 23], [20, 28, 36], [28, 38, 50]];

// Where the robin is at a tick, 0 to 255: it eases between waypoints, or turns on the spot at the higher levels.
export function robinAt(spec, tick) {
  const points = spec.points;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    if (tick > to.t) continue;
    const part = Math.max(0, (tick - from.t) / (to.t - from.t));
    return Math.round(from.x + (to.x - from.x) * (spec.eased ? part * part * (3 - 2 * part) : part));
  }
  return points[points.length - 1].x;
}

export default {
  id: "follow-the-robin",
  category: "fingers",
  verb: "Follow the robin",
  cast: "all",
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: ["at", "on"],
  player: ["at", "state", "share"],
  shared: ["robin", "tick"],

  setup(rng, { level }) {
    const total = TOTAL[level];
    const first = level === 0 ? rng.pick([12, 243]) : rng.int(40, 215);
    const points = [{ t: 0, x: first }, { t: LEAD, x: first }];
    if (level === 0) points.push({ t: total, x: 255 - first });
    while (points[points.length - 1].t < total) {
      const last = points[points.length - 1];
      const way = last.x < EDGE + SHORTEST ? 1 : last.x > 255 - EDGE - SHORTEST ? -1 : rng.pick([-1, 1]);
      const speed = rng.pick(SPEEDS[level]);
      let far = rng.int(SHORTEST, way > 0 ? 255 - EDGE - last.x : last.x - EDGE);
      let ticks = Math.max(12, Math.round((far * 10) / speed));
      // The last glide is cut where the round ends.
      if (last.t + ticks > total - 12) { ticks = total - last.t; far = Math.min(far, Math.round((ticks * speed) / 10)); }
      points.push({ t: last.t + ticks, x: last.x + way * far });
    }
    return { level, reach: REACH[level], eased: level < 2, total, points };
  },

  start(spec, cast) {
    return {
      tick: 0, robin: spec.points[0].x, judged: spec.total - LEAD, finished: false, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ hits: 0, at: 0, state: 0, run: 0, lost: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.robin = robinAt(spec, tick);
    state.beat = tick > LEAD && tick < spec.total && spec.points.some((point) => point.t === tick);
    // A pointer may trail the robin: anywhere the robin has been in the last few ticks counts.
    let low = state.robin;
    let high = state.robin;
    for (let k = 1; k <= BACK; k++) {
      const was = robinAt(spec, tick - k);
      low = Math.min(low, was);
      high = Math.max(high, was);
    }
    state.members.forEach((member, j) => {
      const on = (input[j]?.on || 0) > 0;
      if (on) member.at = input[j].at || 0;
      const near = on && member.at >= low - spec.reach && member.at <= high + spec.reach;
      member.state = near ? 2 : on ? 1 : 0;
      if (tick < LEAD || tick >= spec.total) return;
      if (near) {
        member.hits += 1;
        member.run += 1;
        member.lost = 0;
        if (member.run % 45 === 15) state.good.push(j);
      } else {
        member.run = 0;
        member.lost += 1;
        if (member.lost === 20) state.bad.push(j);
      }
    });
    if (tick + 1 >= spec.total) state.finished = true;
  },

  publish(state, out) {
    out.shared.robin = state.robin;
    out.shared.tick = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].at = member.at;
      out.player[j].state = member.state;
      out.player[j].share = Math.round((100 * member.hits) / state.judged);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state) {
    const each = state.members.map((member) => Math.min(1, member.hits / (state.judged * SLACK)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect: (spec, tick) => ({ act: 0, at: robinAt(spec, tick), on: 1 }),
};
