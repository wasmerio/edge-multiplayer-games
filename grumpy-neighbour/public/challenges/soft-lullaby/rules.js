// Soft Lullaby: hum one soft note, then keep your loudness inside a band that moves away from that note.
const LEAD = 20;
const HUM = 45;
const SAMPLE = 20;
const NOTE = 110;
const RISE = 4;
// By level; level 0 is the practice: one wide band that stays on the opening note.
const HALF = [50, 30, 26, 23];
const STEP = [0, 64, 56, 50];
const HEIGHTS = [1, 2, 3, 3];
const PARTS = [1, 5, 6, 7];
const LENGTHS = [[150, 150], [80, 100], [70, 90], [60, 80]];
const GRACE = [0, 18, 14, 6];
const GLIDE = [0, 0, 0, 24];

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

export function partAt(spec, tick) {
  for (let index = 0; index < spec.parts.length; index++) {
    const part = spec.parts[index];
    if (tick >= part.from && tick < part.from + part.len) return { index, part, into: tick - part.from };
  }
  return null;
}

// How far above the opening note the middle of the band is at this tick.
export function offsetAt(spec, tick) {
  const at = partAt(spec, tick);
  if (!at) return tick < spec.total ? 0 : spec.parts[spec.parts.length - 1].h * spec.step - spec.mid;
  const before = at.index > 0 ? spec.parts[at.index - 1].h : spec.step ? spec.mid / spec.step : 0;
  const part = at.into < spec.glide ? before + ((at.part.h - before) * at.into) / spec.glide : at.part.h;
  return part * spec.step - spec.mid;
}

export default {
  id: "soft-lullaby",
  category: "voice",
  verb: "Hum in the band",
  cast: 1,
  sensors: ["level"],
  length: "medium",
  timeout: "score",
  signals: ["hum"],
  player: ["level", "base", "pct", "in"],
  shared: ["cursor"],

  setup(rng, { level }) {
    const parts = [];
    let from = LEAD + HUM;
    let h = 0;
    let before = 0;
    for (let i = 0; i < PARTS[level]; i++) {
      // Never back to the height before last: one steady note fits a third of the round at most.
      const open = [0, 1, 2].slice(0, HEIGHTS[level]).filter((each) => each !== h);
      const fresh = open.filter((each) => each !== before);
      if (open.length) { before = h; h = rng.pick(fresh.length ? fresh : open); }
      const len = rng.int(LENGTHS[level][0], LENGTHS[level][1]);
      parts.push({ from, len, h });
      from += len;
    }
    const half = HALF[level];
    const step = STEP[level];
    // The opening note sits in the middle height, so the band goes both up and down from it.
    const mid = ((HEIGHTS[level] - 1) / 2) * step;
    return {
      level, half, step, mid, lead: LEAD, hum: HUM, grace: GRACE[level], glide: GLIDE[level], parts, total: from,
      judged: parts.reduce((sum, part) => sum + part.len - GRACE[level], 0),
      lo: half + 12 + mid, hi: 255 - mid - half - 8,
    };
  },

  start(spec, cast) {
    return {
      spec, tick: 0,
      members: Array.from({ length: cast }, () => ({ level: 0, press: 0, sum: 0, base: spec.lo, inside: 0, part: 0, in: false })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    if (tick >= spec.total) { state.beat = false; state.finished = true; return; }
    const at = partAt(spec, tick);
    const middle = offsetAt(spec, tick);
    const first = spec.lead + spec.hum - SAMPLE;
    state.beat = tick === spec.lead || at?.into === 0;
    state.members.forEach((member, j) => {
      // The button stands in for a missing microphone: held, the level climbs; let go, it sinks.
      member.press = clamp(member.press + (input[j]?.act ? RISE : -RISE), 0, 255);
      member.level = Math.max(input[j]?.hum || 0, member.press);
      if (!at) {
        if (tick >= first) member.sum += member.level;
        member.base = clamp(Math.round(tick >= first ? member.sum / (tick - first + 1) : member.level), spec.lo, spec.hi);
        member.in = false;
        return;
      }
      if (at.into === 0) member.part = 0;
      member.in = Math.abs(member.level - member.base - middle) <= spec.half;
      if (member.in && at.into >= spec.grace) { member.inside += 1; member.part += 1; }
      if (at.into === at.part.len - 1) (member.part >= (at.part.len - spec.grace) * 0.7 ? state.good : state.bad).push(j);
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    state.members.forEach((member, j) => {
      out.player[j].level = member.level;
      out.player[j].base = member.base;
      out.player[j].pct = Math.round((100 * member.inside) / state.spec.judged);
      out.player[j].in = member.in ? 1 : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.inside / spec.judged));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    if (tick < spec.lead) return { act: 0, hum: 0 };
    return { act: 0, hum: NOTE + Math.round(offsetAt(spec, tick)) };
  },
};
