// Neighbour Says: do the called action (shout, wave or knock), and only it, but only while the neighbour's lamp is lit.
export const ACTS = ["SHOUT", "WAVE", "KNOCK"];
export const LINE = 128;
const LEAD = 30;
const GRACE = 8;
// Ticks over the line that count as doing it: a level is noisy, the button is not.
const NEED = [3, 3, 1];
// By level; level 0 is the practice: one lit SHOUT, then one dark call.
const TABLE = [
  { calls: 2, len: 75, rest: 20, dark: 1, twin: 0 },
  { calls: 7, len: 75, rest: 24, dark: 2, twin: 0 },
  { calls: 9, len: 60, rest: 22, dark: 3, twin: 0 },
  { calls: 10, len: 54, rest: 20, dark: 3, twin: 3 },
];

// The call that is open at this tick, or null between calls.
export function callAt(spec, tick) {
  const index = spec.calls.findIndex((call) => tick >= call.from && tick < call.from + call.len);
  return index < 0 ? null : { index, call: spec.calls[index], into: tick - spec.calls[index].from };
}

const did = (member) => member.seen.reduce((bits, ticks, k) => bits | (ticks >= NEED[k] ? 1 << k : 0), 0);
const each = (member, spec) => Math.max(0, Math.min(1, (member.right - member.broken) / spec.lit));

export default {
  id: "neighbour-says",
  category: "body",
  verb: "Obey the lit lamp",
  cast: "all",
  sensors: ["tap", "level", "motion"],
  length: "medium",
  timeout: "score",
  signals: ["shout", "wave"],
  player: ["shout", "wave", "did", "right", "broken", "last"],
  shared: ["cursor"],

  setup(rng, { level }) {
    const t = TABLE[level];
    // The first call is always lit; dark calls and double calls fall anywhere after it.
    const order = rng.shuffle(Array.from({ length: t.calls - 1 }, (_, i) => i + 1));
    const dark = new Set(order.slice(0, t.dark));
    const twin = new Set(order.slice(t.dark, t.dark + t.twin));
    const deck = rng.shuffle(Array.from({ length: t.calls }, (_, i) => i % 3));
    const calls = deck.map((dealt, i) => {
      const act = level > 0 ? dealt : i === 0 ? 0 : rng.int(1, 2);
      const acts = twin.has(i) ? [act, (act + rng.int(1, 2)) % 3].sort() : [act];
      return { from: LEAD + i * (t.len + t.rest), len: t.len, lit: !dark.has(i), acts };
    });
    return { level, grace: GRACE, calls, lit: t.calls - t.dark, total: LEAD + t.calls * (t.len + t.rest) };
  },

  start(spec, cast) {
    return {
      tick: 0,
      members: Array.from({ length: cast }, () => ({ levels: [0, 0, 0], seen: [0, 0, 0], right: 0, broken: 0, last: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    const at = callAt(spec, tick);
    state.beat = at?.into === 0;
    state.members.forEach((member, j) => {
      member.levels = [input[j]?.shout || 0, input[j]?.wave || 0, input[j]?.act ? 255 : 0];
      if (!at) return;
      if (at.into === 0) { member.seen = [0, 0, 0]; member.last = 0; }
      // The first ticks of a call are free: the last shout is still fading.
      if (at.into >= spec.grace) member.levels.forEach((level, k) => { if (level >= LINE) member.seen[k] += 1; });
      if (at.into !== at.call.len - 1) return;
      const done = did(member);
      const right = at.call.lit ? done === at.call.acts.reduce((bits, k) => bits | (1 << k), 0) : done === 0;
      if (at.call.lit && right) member.right += 1;
      if (!at.call.lit && !right) member.broken += 1;
      member.last = right ? 1 : 2;
      (right ? state.good : state.bad).push(j);
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].shout = member.levels[0];
      out.player[j].wave = member.levels[1];
      // Bits 1, 2, 4: done in this call. Bit 8: the button is down now.
      out.player[j].did = did(member) | (member.levels[2] ? 8 : 0);
      out.player[j].right = member.right;
      out.player[j].broken = member.broken;
      out.player[j].last = member.last;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + each(member, spec), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = callAt(spec, tick);
    const acts = at && at.call.lit && at.into >= spec.grace + 6 && at.into < spec.grace + 18 ? at.call.acts : [];
    return { act: acts.includes(2) ? 1 : 0, shout: acts.includes(0) ? 230 : 0, wave: acts.includes(1) ? 230 : 0 };
  },
};
