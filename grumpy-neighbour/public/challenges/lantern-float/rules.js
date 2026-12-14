// Lantern Float: a paper lantern sinks by itself and rises while the button is held; keep it inside a drifting band of sky.
export const SKY = 1000;
const LEAD = 30;
const PERIOD = 18;
const SEGMENT = 90;
const GUST = 24;
const FULL = 0.85;
// By level; level 0 is the practice: a wide band that stays still.
const TOTAL = [210, 600, 600, 600];
const UP = [0.06, 0.06, 0.055, 0.05];
const DOWN = [0.02, 0.02, 0.022, 0.025];
const FOLLOW = [0.12, 0.12, 0.1, 0.09];
const HALF = [[180, 180], [150, 120], [135, 110], [120, 95]];
const DRIFT = [[0, 0], [150, 230], [150, 260], [180, 300]];
const GUSTS = [0, 0, 3, 5];
const PUSH = [0, 0, 6, 8];
// How long the bot holds in each stretch of PERIOD ticks: never a short press, never a short gap.
const HOLDS = [0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, PERIOD];

// The middle of the band at a tick: it glides from one waypoint to the next.
export function bandAt(spec, tick) {
  const at = Math.max(0, Math.min(tick, spec.total)) / SEGMENT;
  const i = Math.min(Math.floor(at), spec.way.length - 2);
  const part = (1 - Math.cos(Math.PI * Math.min(1, at - i))) / 2;
  return spec.way[i] + (spec.way[i + 1] - spec.way[i]) * part;
}

export const halfAt = (spec, tick) => spec.half[0] + (spec.half[1] - spec.half[0]) * Math.min(1, tick / spec.total);

export function gustAt(spec, tick) {
  for (const gust of spec.gusts) if (tick >= gust.at && tick < gust.at + GUST) return gust.push;
  return 0;
}

// One tick of a lantern: the flame warms while held and cools by itself, and the paper follows the flame.
function float(body, spec, held, tick) {
  body.heat += held ? (SKY - body.heat) * spec.up : -body.heat * spec.down;
  body.y = Math.max(0, Math.min(SKY, body.y + (body.heat - body.y) * spec.follow + gustAt(spec, tick)));
}

// The bot's holds, found by flying the lantern ahead; a hold is taken as one tick longer, between a clean and a smeared press.
function plan(spec) {
  const body = { heat: spec.way[0], y: spec.way[0] };
  const held = (n, t) => t % PERIOD < (n === 0 || n === PERIOD ? n : n + 1);
  const holds = [];
  for (let from = 0; from < spec.total; from += PERIOD) {
    let best = 0;
    let least = Infinity;
    for (const n of HOLDS) {
      const ahead = { ...body };
      let cost = 0;
      for (let t = from; t < from + PERIOD * 2; t++) {
        float(ahead, spec, held(n, t), t);
        cost += (ahead.y - bandAt(spec, t)) ** 2;
      }
      if (cost < least) { least = cost; best = n; }
    }
    holds.push(best);
    for (let t = from; t < from + PERIOD; t++) float(body, spec, held(best, t), t);
  }
  return holds;
}

export default {
  id: "lantern-float",
  category: "fingers",
  verb: "Float the lantern",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["height", "inside", "held", "pct"],
  shared: ["tick", "band", "half", "gust"],

  setup(rng, { level }) {
    const [least, most] = DRIFT[level];
    const lo = HALF[level][0] + 60;
    const way = [rng.int(440, 560)];
    for (let i = 1; i < Math.floor(TOTAL[level] / SEGMENT) + 2; i++) {
      const prev = way[i - 1];
      const step = rng.int(least, most);
      const up = prev + step <= SKY - lo;
      const down = prev - step >= lo;
      way.push(up && down ? prev + rng.pick([-1, 1]) * step : up ? prev + step : down ? prev - step : prev < SKY / 2 ? SKY - lo : lo);
    }
    const slot = Math.floor((TOTAL[level] - LEAD - 60) / Math.max(1, GUSTS[level]));
    const gusts = Array.from({ length: GUSTS[level] }, (_, i) => ({ at: LEAD + 40 + i * slot + rng.int(0, slot - GUST - 20), push: rng.pick([-1, 1]) * PUSH[level] }));
    const spec = { level, total: TOTAL[level], lead: LEAD, up: UP[level], down: DOWN[level], follow: FOLLOW[level], half: HALF[level], way, gusts };
    spec.plan = plan(spec);
    return spec;
  },

  start(spec, cast) {
    return {
      spec, tick: 0, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ heat: spec.way[0], y: spec.way[0], kept: 0, inside: true, held: false })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick + 1;
    const middle = bandAt(spec, tick);
    const half = halfAt(spec, tick);
    state.members.forEach((member, j) => {
      member.held = Boolean(input[j]?.act);
      float(member, spec, member.held, tick);
      const inside = Math.abs(member.y - middle) <= half;
      if (tick >= LEAD) {
        if (inside) member.kept += 1;
        if (inside !== member.inside) (inside ? state.good : state.bad).push(j);
      }
      member.inside = inside;
    });
  },

  publish(state, out) {
    const { spec, tick } = state;
    const gust = gustAt(spec, tick);
    out.shared.tick = tick;
    out.shared.band = Math.round(bandAt(spec, tick));
    out.shared.half = Math.round(halfAt(spec, tick));
    out.shared.gust = gust > 0 ? 1 : gust < 0 ? 2 : 0;
    state.members.forEach((member, j) => {
      out.player[j].height = Math.round((member.y / SKY) * 255);
      out.player[j].inside = member.inside ? 1 : 0;
      out.player[j].held = member.held ? 1 : 0;
      out.player[j].pct = Math.round(Math.min(1, member.kept / ((spec.total - LEAD) * FULL)) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.kept / ((spec.total - LEAD) * FULL)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state, spec) => state.tick >= spec.total,

  perfect(spec, tick) {
    return { act: tick % PERIOD < (spec.plan[Math.floor(tick / PERIOD)] ?? 0) ? 1 : 0 };
  },
};
