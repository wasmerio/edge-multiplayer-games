// Four Candles: candles burn down at the edges of the picture; motion that clearly leads in one zone relights its candle.
export const ZONES = ["left", "right", "top", "bottom"];
export const FULL = 1000;
const REFILL = 40;
const LEAD_MIN = 64;
const MARGIN = 48;
const WAVE = 230;
const GUST = 90;
// By level; level 0 is the practice: two candles, nearly out.
const TABLE = [
  { n: 2, total: 180, burn: [5, 5], wax: [200, 240], gusts: 0 },
  { n: 4, total: 810, burn: [2, 4], wax: [300, 520], gusts: 0 },
  { n: 4, total: 810, burn: [3, 5], wax: [300, 480], gusts: 0 },
  { n: 4, total: 810, burn: [3, 6], wax: [280, 450], gusts: 3 },
];

// The candle a draught blows on at this tick, or -1.
export const gustAt = (spec, tick) => spec.gusts.find((gust) => tick >= gust.from && tick < gust.from + GUST)?.zone ?? -1;
const burnOf = (spec, i, tick) => spec.burn[i] * (gustAt(spec, tick) === i ? 2 : 1);
const fresh = (spec) => ({ wax: [...spec.wax], heat: spec.wax.map(() => 0), lead: -1, lit: 0 });

// One tick of one performer's candles. levels[i] is the motion in zone i, 0 to 255. Returns what changed.
function advance(member, spec, levels, tick) {
  const heat = member.heat = member.heat.map((was, i) => (was * 3 + (levels[i] || 0)) >> 2);
  let lead = 0;
  for (let i = 1; i < spec.n; i++) if (heat[i] > heat[lead]) lead = i;
  const rest = Math.max(0, ...heat.filter((_, i) => i !== lead));
  // A zone relights only while it clearly leads: moving everywhere lights nothing.
  if (heat[lead] < LEAD_MIN || heat[lead] - rest < MARGIN) lead = -1;
  member.lead = lead;
  let filled = false;
  let died = false;
  member.wax = member.wax.map((wax, i) => {
    const next = i === lead ? Math.min(FULL, wax + REFILL) : Math.max(0, wax - burnOf(spec, i, tick));
    if (next === FULL && wax < FULL) filled = true;
    if (next === 0 && wax > 0) died = true;
    if (next > 0) member.lit += 1;
    return next;
  });
  return { filled, died };
}

// The flawless player's waves, as [tick, zone] from that tick on (-1: rest): tend whichever candle dies soonest.
function plan(spec) {
  const member = fresh(spec);
  const waves = [];
  let target = -1;
  for (let tick = 0; tick < spec.total; tick++) {
    let next = target;
    if (target >= 0 && member.wax[target] >= FULL - REFILL) next = -1;
    if (next < 0) {
      const left = member.wax.map((wax, i) => wax / burnOf(spec, i, tick));
      const soonest = left.indexOf(Math.min(...left));
      if (left[soonest] < 120) next = soonest;
    }
    if (next !== target) { target = next; waves.push([tick, target]); }
    advance(member, spec, spec.wax.map((_, i) => (i === target ? WAVE : 0)), tick);
  }
  return waves;
}

const share = (member, spec) => Math.min(1, member.lit / (spec.total * spec.n));

export default {
  id: "four-candles",
  category: "body",
  verb: "Keep the candles lit",
  cast: 1,
  sensors: ["motion"],
  length: "medium",
  timeout: "score",
  signals: ZONES,
  player: [...ZONES, "lead", "pct"],
  shared: ["cursor", "wind"],

  setup(rng, { level }) {
    const row = TABLE[level];
    const wax = Array.from({ length: row.n }, () => rng.int(row.wax[0], row.wax[1]));
    // The practice is always left first, then right.
    if (level === 0) wax[1] = wax[0] + 60;
    const burn = Array.from({ length: row.n }, () => rng.int(row.burn[0], row.burn[1]));
    const gusts = Array.from({ length: row.gusts }, (_, i) => ({ from: 150 + i * 210 + rng.int(0, 60), zone: rng.int(0, row.n - 1) }));
    const spec = { level, n: row.n, total: row.total, wax, burn, gusts };
    spec.waves = plan(spec);
    return spec;
  },

  start(spec, cast) {
    return { spec, tick: 0, members: Array.from({ length: cast }, () => fresh(spec)), good: [], bad: [], beat: false, finished: false };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.beat = spec.gusts.some((gust) => gust.from === tick);
    state.members.forEach((member, j) => {
      const { filled, died } = advance(member, spec, ZONES.map((zone) => input[j]?.[zone] || 0), tick);
      if (filled) state.good.push(j);
      if (died) state.bad.push(j);
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    const spec = state.spec;
    out.shared.cursor = Math.min(state.tick, spec.total);
    out.shared.wind = gustAt(spec, state.tick) + 1;
    state.members.forEach((member, j) => {
      member.wax.forEach((wax, i) => { out.player[j][ZONES[i]] = Math.ceil((wax * 255) / FULL); });
      out.player[j].lead = member.lead + 1;
      out.player[j].pct = Math.round(share(member, spec) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + share(member, spec), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    let zone = -1;
    for (const [from, to] of spec.waves) { if (from > tick) break; zone = to; }
    return zone < 0 ? { act: 0 } : { act: 0, [ZONES[zone]]: WAVE };
  },
};
