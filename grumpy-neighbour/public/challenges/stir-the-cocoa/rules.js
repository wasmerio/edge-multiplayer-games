// Stir the Cocoa: the cast circles a hand round the pot; the host counts turns the asked way, then flips the way.
export const TAU = Math.PI * 2;
const LEAD = 15;
// Ticks left after a flawless stirrer's last stretch: a slow stirrer runs out of time.
const SPARE = 40;
// What a flawless stirrer adds to each stretch, in turns, so a late reading still completes it.
const MARGIN = 0.25;
const AMT = 40;
const DEAD = 24;
// A reading that leaps further than this in one tick is a new place, not a stir.
const JUMP = 0.7;
// How far a wrong-way stir can set a member back: it stalls, it never undoes.
const SLACK = 0.8;
const REACH = 90;
// By level; level 0 is the practice: three slow turns one way.
const PACE = [45, 40, 34, 30];
const COUNTS = [
  () => [3],
  (rng) => [rng.int(2, 3), rng.int(2, 3)],
  (rng) => [rng.int(2, 3), rng.int(2, 3), rng.int(2, 3)],
  (rng) => { const first = rng.int(2, 3); return [first, 5 - first, first, 5 - first]; },
];

const wrap = (angle) => angle - TAU * Math.round(angle / TAU);
const turnsOf = (member, spec) => {
  const part = spec.parts[member.seg];
  return part ? member.done + Math.max(0, Math.min(part.turns, member.best / TAU)) : spec.asked;
};

export default {
  id: "stir-the-cocoa",
  category: "body",
  verb: "Stir the cocoa",
  cast: 1,
  sensors: ["motion"],
  length: "short",
  timeout: "score",
  signals: ["x", "y", "amt"],
  player: ["angle", "seg", "part", "way"],
  shared: ["tick"],

  setup(rng, { level }) {
    const way = rng.pick([1, -1]);
    const begin = rng.int(0, 15);
    let from = LEAD;
    const parts = COUNTS[level](rng).map((turns, i) => {
      const part = { dir: i % 2 ? -way : way, turns, from, len: Math.ceil((turns + MARGIN) * PACE[level]) };
      from += part.len;
      return part;
    });
    return { level, pace: PACE[level], begin, parts, asked: parts.reduce((sum, part) => sum + part.turns, 0), limit: from + (level === 0 ? 60 : SPARE) };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, good: [], beat: false, finished: false,
      members: Array.from({ length: cast }, () => ({ seg: 0, done: 0, net: 0, best: 0, last: null, angle: (spec.begin / 16) * TAU, quiet: 0, way: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.tick = tick;
    state.good = [];
    state.beat = false;
    state.members.forEach((member, j) => {
      const part = spec.parts[member.seg];
      const got = input[j] ?? {};
      const dx = (got.x || 0) - 128;
      const dy = (got.y || 0) - 128;
      member.way = 0;
      if (!part || (got.amt || 0) < AMT || dx * dx + dy * dy < DEAD * DEAD) {
        member.quiet += 1;
        if (member.quiet > 8) member.last = null;
        return;
      }
      const angle = Math.atan2(dy, dx);
      const turn = member.last === null ? 0 : wrap(angle - member.last);
      member.last = member.angle = angle;
      member.quiet = 0;
      if (Math.abs(turn) > JUMP) return;
      const before = Math.floor(member.best / TAU);
      member.net = Math.max(member.best - SLACK, member.net + turn * part.dir);
      member.best = Math.max(member.best, member.net);
      member.way = turn * part.dir > 0.01 ? 1 : turn * part.dir < -0.01 ? 2 : 0;
      if (Math.floor(member.best / TAU) > before) state.good.push(j);
      if (member.best < part.turns * TAU) return;
      member.done += part.turns;
      member.seg += 1;
      member.net = member.best = 0;
      state.beat = true;
    });
    if (tick >= spec.limit - 1 || state.members.every((member) => member.seg >= spec.parts.length)) state.finished = true;
  },

  publish(state, out) {
    out.shared.tick = Math.min(65535, state.tick);
    state.members.forEach((member, j) => {
      out.player[j].angle = Math.round((((member.angle % TAU) + TAU) % TAU) / TAU * 255);
      out.player[j].seg = member.seg;
      out.player[j].part = Math.min(255, Math.floor((member.best / TAU) * 16));
      out.player[j].way = member.way;
    });
    for (const j of state.good) out.good(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, turnsOf(member, spec) / spec.asked)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    let angle = (spec.begin / 16) * TAU;
    let stirring = false;
    for (const part of spec.parts) {
      angle += (part.dir * Math.max(0, Math.min(part.len, tick - part.from)) * TAU) / spec.pace;
      if (tick >= part.from && tick < part.from + part.len) stirring = true;
    }
    return { act: 0, x: Math.round(128 + REACH * Math.cos(angle)), y: Math.round(128 + REACH * Math.sin(angle)), amt: stirring ? 200 : 0 };
  },
};
