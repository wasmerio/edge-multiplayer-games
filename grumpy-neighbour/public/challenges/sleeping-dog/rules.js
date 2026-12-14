// Sleeping Dog: wave big to set your own line, then creep along the path with movement that stays under it.
export const WAVE = 45;
export const SETTLE = 30;
const FLOOR = 30;
const WAKE = 12;
const STOP = 30;
const RAMP = 5;
const MARGIN = 0.04;
// By level; level 0 is the practice: a short path, a high line and no stirring.
const NEED = [80, 240, 260, 280];
const SPAN = [170, 660, 760, 820];
const SHARE = [70, 50, 45, 40];
const ZONES = [0, 0, 2, 3];
const DEPTH = [1, 1, 0.6, 0.5];
const SLIP = [0.1, 0.1, 0.1, 0.14];

const fresh = () => ({ level: 0, slow: 0, peak: 0, line: FLOOR, pos: 0, over: 0, stop: 0, hold: 0, wakes: 0 });
const inZone = (spec, pos, margin = 0) => spec.zones.some((zone) => pos > zone.from - margin && pos < zone.to + margin);
export const lineAt = (spec, member) => Math.round(member.line * (inZone(spec, member.pos) ? spec.depth : 1));
export const phaseAt = (spec, tick) => (tick < WAVE ? 0 : tick < WAVE + SETTLE ? 1 : tick < spec.total ? 2 : 3);

// One tick of one performer. Returns 1 on arriving, -1 on waking the dog, else 0.
function advance(member, spec, raw, tick) {
  member.level = (member.level + raw) >> 1;
  if (tick < WAVE) {
    member.slow = (member.slow * 7 + raw) / 8;
    member.peak = Math.max(member.peak, member.slow);
    return 0;
  }
  if (tick < WAVE + SETTLE) { member.line = Math.max(FLOOR, Math.round(member.peak * spec.share)); return 0; }
  if (member.pos >= 1) return 0;
  if (member.stop > 0) { member.stop -= 1; member.over = 0; return 0; }
  if (member.level > lineAt(spec, member)) {
    member.over += 1;
    if (member.over < WAKE) return 0;
    member.over = 0;
    member.stop = spec.stop;
    member.wakes += 1;
    member.pos = Math.max(0, member.pos - spec.slip);
    return -1;
  }
  member.over = Math.max(0, member.over - 1);
  member.pos = Math.min(1, member.pos + Math.min(1, member.level / spec.pace) / spec.need);
  return member.pos >= 1 ? 1 : 0;
}

// The flawless walk, tick by tick: a full wave, then four fifths of the line, slowing a little before each stir.
const plans = new WeakMap();
function plan(spec) {
  let made = plans.get(spec);
  if (made) return made;
  made = [];
  const member = fresh();
  for (let tick = 0; tick < spec.total; tick++) {
    let raw = 0;
    if (tick < WAVE) raw = 255;
    else if (tick >= WAVE + SETTLE && member.pos < 1) raw = Math.floor(member.line * 0.8 * (inZone(spec, member.pos, MARGIN) ? spec.depth : 1));
    made.push(raw);
    advance(member, spec, raw, tick);
  }
  plans.set(spec, made);
  return made;
}

export default {
  id: "sleeping-dog",
  category: "body",
  verb: "Sneak past Rex",
  cast: "all",
  sensors: ["motion"],
  length: "medium",
  timeout: "score",
  signals: ["motion"],
  player: ["pos", "level", "line", "mood", "wakes"],
  shared: ["phase", "cursor"],

  setup(rng, { level }) {
    const share = (SHARE[level] + rng.int(0, 6)) / 100;
    const zones = [];
    const slot = Math.floor(80 / Math.max(1, ZONES[level]));
    for (let i = 0; i < ZONES[level]; i++) {
      const from = 12 + i * slot + rng.int(0, slot - 14);
      zones.push({ from: from / 100, to: (from + 8) / 100 });
    }
    return {
      level, share, zones, depth: DEPTH[level], slip: SLIP[level], stop: STOP,
      need: NEED[level] + rng.int(0, 24), pace: Math.round(160 * share), total: WAVE + SETTLE + SPAN[level],
    };
  },

  start(spec, cast) {
    return { spec, tick: 0, members: Array.from({ length: cast }, fresh), good: [], bad: [], beat: false };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.beat = tick === WAVE || tick === WAVE + SETTLE;
    state.members.forEach((member, j) => {
      const act = Boolean(input[j]?.act);
      member.hold = act ? member.hold + 1 : 0;
      // The button stands in for the camera: held for the wave, then a creep that grows while it is held.
      const button = tick < WAVE + SETTLE ? (act ? 255 : 0) : Math.min(255, member.hold * RAMP);
      const result = advance(member, spec, Math.max(input[j]?.motion || 0, button), tick);
      if (result > 0) state.good.push(j);
      if (result < 0) state.bad.push(j);
    });
  },

  publish(state, out) {
    const spec = state.spec;
    out.shared.phase = phaseAt(spec, state.tick);
    out.shared.cursor = Math.min(state.tick, spec.total);
    state.members.forEach((member, j) => {
      out.player[j].pos = Math.round(member.pos * 255);
      out.player[j].level = member.level;
      out.player[j].line = Math.min(255, lineAt(spec, member));
      // 0 sneaking, 1 the ear twitches, 2 awake, 3 past the dog.
      out.player[j].mood = member.pos >= 1 ? 3 : member.stop > 0 ? 2 : member.over > 0 ? 1 : 0;
      out.player[j].wakes = Math.min(255, member.wakes);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state) => state.members.reduce((sum, member) => sum + member.pos, 0) / Math.max(1, state.members.length),

  done: (state, spec) => state.tick >= spec.total - 1 || state.members.every((member) => member.pos >= 1),

  perfect(spec, tick) {
    return { act: tick < WAVE ? 1 : 0, motion: plan(spec)[tick] ?? 0 };
  },
};
