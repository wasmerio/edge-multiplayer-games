// On and off: a level must be high during the "on" stretches and low during the "off" ones.
// The rules half of that mechanic, shared by every challenge of this shape (loud and hush, dance and
// freeze). A challenge supplies its stretch lengths per level, its signal and its words.
export const ON_AT = 128;
const PERFECT = 220;

// table[level] is { count, min, max, lead, grace }: stretches alternate, the first one after the lead is "on".
export function setup(rng, table, level) {
  const { count, min, max, lead, grace } = table[level];
  const parts = [{ on: false, len: lead, from: 0 }];
  for (let i = 0; i < count; i++) {
    const last = parts[parts.length - 1];
    parts.push({ on: i % 2 === 0, len: rng.int(min, max), from: last.from + last.len });
  }
  const judged = (on) => parts.filter((part) => part.on === on).reduce((sum, part) => sum + Math.max(0, part.len - grace), 0);
  const end = parts[parts.length - 1];
  return { level, grace, parts, total: end.from + end.len, onTicks: judged(true), offTicks: judged(false) };
}

export function partAt(spec, tick) {
  for (let index = 0; index < spec.parts.length; index++) {
    const part = spec.parts[index];
    if (tick < part.from + part.len) return { index, part, into: tick - part.from };
  }
  return null;
}

export function start(spec, cast) {
  return {
    spec, tick: 0, on: false,
    members: Array.from({ length: cast }, () => ({ level: 0, hit: 0, noise: 0, part: 0 })),
    good: [], bad: [], beat: false, finished: false,
  };
}

// levels[j] is cast member j's level, 0 to 255.
export function step(state, spec, levels, tick) {
  state.good = [];
  state.bad = [];
  state.beat = false;
  state.tick = tick;
  const at = partAt(spec, tick);
  if (!at) { state.finished = true; state.on = false; return; }
  const { part, into } = at;
  state.on = part.on;
  state.beat = into === 0 && at.index > 0;
  const judged = Math.max(1, part.len - spec.grace);
  state.members.forEach((member, j) => {
    member.level = levels[j] || 0;
    if (into === 0) member.part = 0;
    const high = member.level >= ON_AT;
    // The first ticks of a stretch are free: nobody reacts in no time.
    if (into >= spec.grace) {
      if (part.on && high) { member.hit += 1; member.part += 1; }
      if (!part.on && high) { member.noise += 1; member.part += 1; }
    }
    if (into !== part.len - 1 || at.index === 0) return;
    if (part.on) (member.part >= judged * 0.7 ? state.good : state.bad).push(j);
    else if (member.part > judged * 0.3) state.bad.push(j);
  });
  if (tick >= spec.total - 1) state.finished = true;
}

const each = (member, spec) => Math.max(0, Math.min(1, member.hit / Math.max(1, spec.onTicks) - member.noise / Math.max(1, spec.offTicks)));

export function publish(state, spec, out) {
  out.shared.cursor = Math.min(state.tick, spec.total);
  out.shared.on = state.on ? 1 : 0;
  state.members.forEach((member, j) => {
    out.player[j].level = member.level;
    out.player[j].pct = Math.round(each(member, spec) * 100);
  });
  for (const j of state.good) out.good(j);
  for (const j of state.bad) out.bad(j);
  if (state.beat) out.beat();
}

export const score = (state, spec) => state.members.reduce((sum, member) => sum + each(member, spec), 0) / Math.max(1, state.members.length);

// What a flawless player sends at this tick, as a level.
export const perfectLevel = (spec, tick) => (partAt(spec, tick)?.part.on ? PERFECT : 0);

// A whole challenge of this shape. `signal` names the sensor value; the button stands in for a missing sensor.
export function onoffChallenge({ signal, table, ...meta }) {
  return {
    ...meta,
    signals: [signal],
    player: ["level", "pct"],
    shared: ["cursor", "on"],
    setup: (rng, { level }) => setup(rng, table, level),
    start,
    step(state, spec, input, tick) {
      step(state, spec, input.map((member) => Math.max(member?.[signal] || 0, member?.act ? 255 : 0)), tick);
    },
    publish: (state, out) => publish(state, state.spec, out),
    score,
    done: (state) => state.finished,
    perfect(spec, tick) {
      const level = perfectLevel(spec, tick);
      return { act: level ? 1 : 0, [signal]: level };
    },
  };
}
