// Chimney Shot: one shout sets the longest throw, then each shout throws a snowball as far as it is loud.
const LEAD = 12;
const SHOUT = 10;
const TAIL = 10;
const QUIET = 4;
const CHARGE = 6;
const FULL = 230;
const FLOOR = 32;
const MIN_RANGE = 96;
const UNSET_RANGE = 160;
const RANGING = 66;
// How far past the chimney's edge a throw still earns something, in thousandths of the lane.
export const REACH = 333;
// By level; level 0 is the practice: one wide chimney in the middle, two throws.
const THROWS = [2, 4, 5, 6];
const LEN = [70, 80, 68, 56];
const HALF = [130, 90, 65, 50];

// Which turn a tick falls in: 0 is the ranging shout, the rest are throws; -1 when the round is over.
export function turnAt(spec, tick) {
  for (let index = 0; index < spec.turns.length; index++) {
    const turn = spec.turns[index];
    if (tick < turn.from + turn.len) return index;
  }
  return -1;
}

const fresh = { armed: false, loud: false, thrown: false, quiet: 0, best: 0 };

export default {
  id: "chimney-shot",
  category: "voice",
  verb: "Shout it in",
  cast: 1,
  sensors: ["level"],
  length: "short",
  timeout: "score",
  signals: ["level"],
  player: ["level", "range", "power", "land", "state", "pct"],
  shared: ["tick"],

  setup(rng, { level }) {
    const half = HALF[level];
    const turns = [{ from: 0, len: RANGING, at: 0, half: 0 }];
    let far = rng.int(0, 1) === 1;
    const middle = rng.int(440, 560);
    for (let i = 0; i < THROWS[level]; i++) {
      const last = turns[turns.length - 1];
      let at = middle;
      if (level === 1) at = rng.int(250, 850 - half);
      if (level >= 2) at = far ? rng.int(600, 850 - half) : rng.int(200 + half, 420);
      far = !far;
      turns.push({ from: last.from + last.len, len: LEN[level], at, half });
    }
    const end = turns[turns.length - 1];
    return { level, turns, total: end.from + end.len + TAIL };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, finished: false, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ ...fresh, recent: [], charge: 0, level: 0, range: UNSET_RANGE, land: 0, points: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    if (tick >= spec.total - 1) state.finished = true;
    const index = turnAt(spec, tick);
    const turn = spec.turns[index];
    const into = turn ? tick - turn.from : -1;
    state.beat = into === 0 && index > 0;
    state.members.forEach((member, j) => {
      // A held button charges up like a shout that grows, so it can stand in for the microphone.
      member.charge = input[j]?.act ? Math.min(255, member.charge + CHARGE) : 0;
      member.level = Math.max(input[j]?.level || 0, member.charge);
      if (!turn) return;
      if (into === 0) Object.assign(member, fresh, { recent: [] });
      if (member.thrown) return;
      const floor = index === 0 ? FLOOR : Math.max(16, Math.round(member.range * 0.15));
      // A shout only counts once the player has been quiet in this turn.
      if (member.level < floor) { member.armed = true; if (member.loud) member.quiet += 1; }
      else if (member.armed) { member.loud = true; member.quiet = 0; }
      const last = into === turn.len - 1;
      if (!member.loud) { if (last && index > 0) state.bad.push(j); return; }
      member.recent.push(member.level);
      if (member.recent.length > 5) member.recent.shift();
      member.best = Math.max(member.best, Math.round(member.recent.reduce((sum, value) => sum + value, 0) / 5));
      if (member.quiet < QUIET && !last) return;
      member.thrown = true;
      if (index === 0) { member.range = Math.max(MIN_RANGE, member.best); state.good.push(j); return; }
      member.land = Math.min(1250, Math.round((member.best * 1000) / member.range));
      const off = Math.max(0, Math.abs(member.land - turn.at) - turn.half);
      member.points += Math.max(0, 1 - off / REACH);
      (off === 0 ? state.good : state.bad).push(j);
    });
  },

  publish(state, out) {
    out.shared.tick = Math.min(65535, state.tick);
    const throws = state.spec.turns.length - 1;
    state.members.forEach((member, j) => {
      const slots = out.player[j];
      slots.level = member.level;
      slots.range = member.range;
      slots.power = member.loud ? Math.min(250, Math.round((member.best * 200) / member.range)) : 0;
      slots.land = Math.round(member.land / 5);
      slots.state = member.thrown ? 3 : member.loud ? 2 : member.armed ? 1 : 0;
      slots.pct = Math.round((member.points / throws) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const throws = spec.turns.length - 1;
    return state.members.reduce((sum, member) => sum + Math.min(1, member.points / throws), 0) / Math.max(1, state.members.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const index = turnAt(spec, tick);
    const turn = spec.turns[index];
    const into = turn ? tick - turn.from : -1;
    if (into < LEAD || into >= LEAD + SHOUT) return { act: 0, level: 0 };
    return { act: 0, level: index === 0 ? FULL : Math.round((turn.at * FULL) / 1000) };
  },
};
