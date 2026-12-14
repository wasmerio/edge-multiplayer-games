// Mountain Echo: shout HO, then be your own echo, each HO clearly quieter than the one before.
const TARGET = [3, 4, 5, 6];
const TOTAL = [240, 420, 420, 420];
const LEAD = 20;
const HOLD = 8;
const TAIL = 12;
// A HO is a rise of RISE over the quietest moment since the last one, to MIN at least.
export const MIN = 45;
const RISE = 40;
// An echo counts when its peak is this far under the last peak.
export const MARGIN = 12;
const QUIET = 3;

// The button stands in for a microphone: the longer the hold, the louder the HO.
const pressed = (held) => (held ? Math.min(255, 40 + 9 * held) : 0);

export default {
  id: "mountain-echo",
  category: "voice",
  verb: "Echo yourself, quieter",
  cast: 1,
  sensors: ["level"],
  length: "short",
  timeout: "score",
  signals: ["level"],
  player: ["level", "last", "chain", "best"],
  shared: ["cursor"],

  setup(rng, { level }) {
    const target = TARGET[level];
    const top = rng.int(228, 250);
    const period = rng.int(20, 26);
    const drop = (top - 64) / (target - 1);
    const aims = Array.from({ length: target }, (_, k) => Math.round(top - k * drop) + (k ? rng.int(-4, 4) : 0));
    return { level, target, period, aims, total: TOTAL[level] };
  },

  start(spec, cast) {
    return {
      tick: 0, won: 0, finished: false, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ level: 0, held: 0, loud: false, low: 0, peak: 0, quiet: 0, last: 0, chain: 0, best: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    state.members.forEach((member, j) => {
      const got = input[j] || {};
      member.held = got.act ? member.held + 1 : 0;
      member.level = Math.max(got.level || 0, pressed(member.held));
      if (!member.loud) {
        member.low = Math.min(member.low, member.level);
        if (member.level >= MIN && member.level >= member.low + RISE) { member.loud = true; member.peak = member.level; member.quiet = 0; }
        return;
      }
      member.peak = Math.max(member.peak, member.level);
      member.quiet = member.level <= member.peak * 0.6 ? member.quiet + 1 : 0;
      if (member.quiet < QUIET) return;
      // The HO is over: its peak extends the chain or starts a new one.
      member.loud = false;
      member.low = member.level;
      if (member.chain > 0 && member.peak <= member.last - MARGIN) { member.chain += 1; state.good.push(j); }
      else if (member.chain > 0) { member.chain = 1; state.bad.push(j); }
      else { member.chain = 1; state.beat = true; }
      member.last = member.peak;
      member.best = Math.max(member.best, member.chain);
    });
    if (state.members.every((member) => member.best >= spec.target)) state.won += 1;
    if (state.won >= TAIL || tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].level = member.level;
      out.player[j].last = member.last;
      out.player[j].chain = Math.min(255, member.chain);
      out.player[j].best = Math.min(255, member.best);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.best / spec.target));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = tick - LEAD;
    const k = Math.floor(at / spec.period);
    const on = at >= 0 && k < spec.aims.length && at % spec.period < HOLD;
    return { act: 0, level: on ? spec.aims[k] : 0 };
  },
};
