// Round Snowball: draw a circle on a square pad in one stroke; the host fits a true circle to it and scores how round and closed it is.
const LEAD = 15;
const GAP = 12;
const TAU = Math.PI * 2;
const OFFSET = 8;
const DRAW = 60;
const MIN_R = 25;
const SAMPLES = 48;
// By level; level 0 is the trial: one snowball, a long slot, a lenient fit.
const SLOTS = [1, 2, 3, 3];
const LENGTH = [190, 130, 100, 90];
const BEST = [0.08, 0.04, 0.035, 0.03];
const WORST = [0.3, 0.11, 0.1, 0.09];

const clamp = (value, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, value));

// Which snowball's slot a tick falls in (its index is the slot count after the last), and how far along.
export function locate(spec, tick) {
  const at = tick - LEAD;
  if (at < 0) return { index: -1, at: tick };
  const span = spec.len + GAP;
  const index = Math.floor(at / span);
  return index >= spec.slots.length ? { index: spec.slots.length, at: 0 } : { index, at: at - index * span };
}

function resample(points) {
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = along[along.length - 1];
  if (!(total > 1)) return null;
  const out = [];
  let k = 1;
  for (let s = 0; s < SAMPLES; s++) {
    const want = (total * s) / (SAMPLES - 1);
    while (k < along.length - 1 && along[k] < want) k++;
    const span = along[k] - along[k - 1] || 1;
    const f = clamp((want - along[k - 1]) / span);
    out.push([points[k - 1][0] + (points[k][0] - points[k - 1][0]) * f, points[k - 1][1] + (points[k][1] - points[k - 1][1]) * f]);
  }
  return out;
}

// The circle that fits a stroke best, and how well the stroke is that circle. value is 0 to 1.
export function fit(points, level = 3) {
  const none = { value: 0, cx: 0, cy: 0, r: 0 };
  if (points.length < 10) return none;
  const pts = resample(points);
  if (!pts) return none;
  const n = pts.length;
  const mx = pts.reduce((sum, p) => sum + p[0], 0) / n;
  const my = pts.reduce((sum, p) => sum + p[1], 0) / n;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const [x, y] of pts) {
    const u = x - mx;
    const v = y - my;
    suu += u * u; svv += v * v; suv += u * v;
    suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-6) return none;
  const a = (suuu + suvv) / 2;
  const b = (svvv + svuu) / 2;
  const uc = (a * svv - b * suv) / det;
  const vc = (b * suu - a * suv) / det;
  const cx = mx + uc;
  const cy = my + vc;
  const r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  if (!(r >= MIN_R)) return { ...none, cx, cy, r: Number.isFinite(r) ? r : 0 };
  const miss = pts.reduce((sum, [x, y]) => sum + Math.abs(Math.hypot(x - cx, y - cy) - r), 0) / n / r;
  let sweep = 0;
  for (let i = 1; i < points.length; i++) {
    const turn = Math.atan2(points[i][1] - cy, points[i][0] - cx) - Math.atan2(points[i - 1][1] - cy, points[i - 1][0] - cx);
    sweep += Math.atan2(Math.sin(turn), Math.cos(turn));
  }
  const first = points[0];
  const last = points[points.length - 1];
  const gap = Math.hypot(first[0] - last[0], first[1] - last[1]) / r;
  const round = clamp((WORST[level] - miss) / (WORST[level] - BEST[level]));
  const closed = Math.min(clamp((1 - gap) / 0.7), clamp((Math.abs(sweep) / TAU - 0.7) / 0.25));
  return { value: round * closed, cx, cy, r };
}

export default {
  id: "round-snowball",
  category: "fingers",
  verb: "Draw a round snowball",
  cast: 1,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: ["x", "y", "pen"],
  player: ["last", "cx", "cy", "r", "done"],
  shared: ["slot", "at"],

  setup(rng, { level }) {
    const slots = [];
    for (let i = 0; i < SLOTS[level]; i++) {
      const r = rng.int(45, 70);
      slots.push({ r, cx: 128 + rng.int(-20, 20), cy: 128 + rng.int(-20, 20), a0: (rng.int(0, 359) * TAU) / 360, dir: rng.pick([1, -1]) });
    }
    return { level, len: LENGTH[level], slots, total: LEAD + slots.length * (LENGTH[level] + GAP), hidden: level === 3 };
  },

  start(spec, cast) {
    return {
      slots: spec.slots.length,
      members: Array.from({ length: cast }, () => ({ res: spec.slots.map(() => 0), points: [], slot: -1, down: false, last: null, done: 0 })),
      at: { index: -1, at: 0 }, good: [], bad: [], finished: false, level: spec.level,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const at = locate(spec, tick);
    state.at = at;
    state.members.forEach((member, j) => {
      const close = () => {
        if (!member.down) return;
        member.down = false;
        const found = fit(member.points, state.level);
        member.res[member.slot] = found.value;
        member.last = found;
        member.done += 1;
        (found.value >= 0.6 ? state.good : state.bad).push(j);
        member.points = [];
      };
      if (member.down && at.index !== member.slot) close();
      if (at.index < 0 || at.index >= state.slots) return;
      const pen = (input[j]?.pen ?? 0) > 0;
      if (pen) {
        if (!member.down) { member.down = true; member.slot = at.index; member.points = []; }
        member.points.push([input[j].x, input[j].y]);
      } else close();
    });
    if (at.index >= state.slots) state.finished = true;
  },

  publish(state, out) {
    out.shared.slot = Math.max(0, state.at.index);
    out.shared.at = state.at.at;
    state.members.forEach((member, j) => {
      const last = member.last;
      out.player[j].last = last ? Math.round(last.value * 255) : 0;
      out.player[j].cx = last ? Math.round(clamp(last.cx, 0, 255)) : 0;
      out.player[j].cy = last ? Math.round(clamp(last.cy, 0, 255)) : 0;
      out.player[j].r = last ? Math.round(clamp(last.r, 0, 255)) : 0;
      out.player[j].done = member.done;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state) {
    const each = state.members.map((member) => member.res.reduce((sum, value) => sum + value, 0) / state.slots);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const { index, at } = locate(spec, tick);
    if (index < 0 || index >= spec.slots.length) return { act: 0 };
    const slot = spec.slots[index];
    if (at < OFFSET || at > OFFSET + DRAW) return { act: 0 };
    const angle = slot.a0 + (slot.dir * TAU * (at - OFFSET)) / DRAW;
    return { act: 0, x: Math.round(slot.cx + slot.r * Math.cos(angle)), y: Math.round(slot.cy + slot.r * Math.sin(angle)), pen: 200 };
  },
};
