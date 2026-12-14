// Carol Steps: hum one note to set home, then slide the hum high, home or low as each step asks.
export const LEAD = 60;
// The note the button hums for a player without a pitch reading, and how far a flawless slide goes.
export const STAND = 97;
export const SLIDE = 8;
// In quarter-tones from home: a step away starts two semitones off, home reaches one semitone.
export const AWAY = 4;
export const NEAR = 2;
const NEED = 20;
// By level; level 0 is the practice: one HIGH step and back HOME, two seconds each.
const TABLE = [
  { count: 2, min: 60, max: 60, kinds: [1], grace: 15 },
  { count: 8, min: 45, max: 60, kinds: [1], grace: 15 },
  { count: 10, min: 36, max: 50, kinds: [1, -1], grace: 12 },
  { count: 14, min: 24, max: 36, kinds: [1, -1], grace: 10 },
];

export function stepAt(spec, tick) {
  for (let index = 0; index < spec.steps.length; index++) {
    const step = spec.steps[index];
    if (tick >= step.from && tick < step.from + step.len) return { index, step, into: tick - step.from };
  }
  return null;
}

// Whether a hum this far from home sits in the asked band; a hum already inside gets one quarter-tone more.
const inside = (kind, off, was) => (kind === 0 ? Math.abs(off) <= NEAR + (was ? 1 : 0) : off * kind >= AWAY - (was ? 1 : 0));
// A hum that sits squarely in another band than the asked one.
const astray = (kind, off) => (kind === 0 ? Math.abs(off) >= AWAY : off * kind <= NEAR);
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const each = (member, spec) => Math.max(0, Math.min(1, (member.right - member.wrong * 0.5) / Math.max(1, spec.judged)));

export default {
  id: "carol-steps",
  category: "voice",
  verb: "Hum high and low",
  cast: 1,
  sensors: ["level"],
  length: "medium",
  timeout: "score",
  signals: ["pitch"],
  player: ["rel", "home", "heard", "ok", "pct"],
  shared: ["cursor"],

  setup(rng, { level }) {
    const { count, min, max, kinds, grace } = TABLE[level];
    const steps = [];
    let kind = 0;
    let from = LEAD;
    for (let i = 0; i < count; i++) {
      kind = rng.pick([0, ...kinds].filter((next) => next !== kind));
      const len = rng.int(min, max);
      steps.push({ kind, from, len });
      from += len;
    }
    return { level, grace, lead: LEAD, steps, total: from, judged: steps.reduce((sum, step) => sum + step.len - grace, 0) };
  },

  start(spec, cast) {
    return {
      spec, tick: 0,
      members: Array.from({ length: cast }, () => ({ pitch: 0, home: 0, heard: [], held: false, right: 0, wrong: 0, part: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    const at = stepAt(spec, tick);
    state.beat = Boolean(at) && at.into === 0;
    if (tick >= spec.total - 1) state.finished = true;
    state.members.forEach((member, j) => {
      // The button hums one fixed note for a player whose device gives no pitch.
      const pitch = input[j]?.pitch || (input[j]?.act ? STAND : 0);
      member.pitch = pitch;
      if (!member.home) {
        if (pitch) member.heard.push(pitch);
        if (tick >= spec.lead - 1 && member.heard.length >= NEED) member.home = median(member.heard);
      }
      if (!at || !member.home) { member.held = false; return; }
      if (at.into === 0) { member.held = false; member.part = 0; }
      const off = pitch - member.home;
      member.held = pitch > 0 && inside(at.step.kind, off, member.held);
      // The first ticks of a step are free: a voice needs a moment to slide.
      if (at.into >= spec.grace && pitch) {
        if (member.held) { member.right += 1; member.part += 1; }
        else if (astray(at.step.kind, off)) member.wrong += 1;
      }
      if (at.into === at.step.len - 1) (member.part >= (at.step.len - spec.grace) * 0.7 ? state.good : state.bad).push(j);
    });
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    state.members.forEach((member, j) => {
      const slot = out.player[j];
      // 0 is silence, 128 is home, one quarter-tone a step.
      slot.rel = !member.pitch ? 0 : member.home ? Math.max(1, Math.min(255, 128 + member.pitch - member.home)) : 128;
      slot.home = member.home;
      slot.heard = Math.min(255, member.heard.length);
      slot.ok = member.held ? 1 : 0;
      slot.pct = Math.round(each(member, state.spec) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + each(member, spec), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    if (tick < spec.lead) return { act: 0, pitch: STAND };
    const at = stepAt(spec, tick);
    return { act: 0, pitch: at ? STAND + at.step.kind * SLIDE : 0 };
  },
};
