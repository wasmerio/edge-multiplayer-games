// Ice Fishing: the float dips at a moment nobody can predict and the cast pulls at once; a press while waiting scares the fish.
// By level; level 0 is the trial: one fish after about three seconds, with a generous second to pull.
const FISH = [1, 5, 6, 7];
const WAIT = [[80, 100], [45, 100], [35, 105], [30, 90]];
const FULL = [18, 13, 12, 11];
const LATE = [45, 32, 28, 24];
const NIBBLES = [0, 0, 1, 2];
const REST = 12;
const GRACE = 6;
const SKEW = 20;
const REACT = 5;
// Ticks a false nibble shows.
export const NIBBLE = 6;

// The fish whose turn a tick falls in.
export function fishAt(spec, tick) {
  let index = 0;
  while (index + 1 < spec.fish.length && spec.fish[index + 1].from <= tick) index += 1;
  return index;
}

const worth = (spec, late) => (late <= spec.full ? 1 : Math.max(0, (spec.late - late) / (spec.late - spec.full)));

// The tick a press was made on: the one its device showed when it sent a stamp, else the tick it arrived.
function pressOf(member, sent, tick) {
  if (sent.presses && sent.presses !== member.count) {
    member.count = sent.presses;
    const age = (tick - (sent.stamp || 0)) & 255;
    return age <= SKEW ? tick - age : tick;
  }
  return sent.tap ? tick : -1;
}

export default {
  id: "ice-fishing",
  category: "fingers",
  verb: "Pull when it dips",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["presses", "stamp"],
  player: ["now", "speed", "mask", "points"],
  shared: ["tick"],

  setup(rng, { level }) {
    const fish = [];
    let from = 0;
    for (let i = 0; i < FISH[level]; i++) {
      const wait = rng.int(WAIT[level][0], WAIT[level][1]);
      const nibbles = [];
      for (let n = 0; n < NIBBLES[level]; n++) if (rng.next() < 0.7) nibbles.push(from + rng.int(12, wait - 18));
      fish.push({ from, dip: from + wait, nibbles });
      from += wait + LATE[level] + REST;
    }
    return { level, full: FULL[level], late: LATE[level], fish, total: from };
  },

  start(spec, cast) {
    return {
      tick: 0, landed: 0, finished: false, good: [], bad: [],
      // now: 0 the fish is still to catch, 1 caught, 2 scared away.
      members: Array.from({ length: cast }, () => ({ index: -1, now: 0, count: 0, speed: 0, mask: 0, values: spec.fish.map(() => 0) })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    const index = fishAt(spec, tick);
    const fish = spec.fish[index];
    state.members.forEach((member, j) => {
      if (member.index !== index) { member.index = index; member.now = 0; }
      const at = pressOf(member, input[j] ?? {}, tick);
      if (at < fish.from + GRACE || member.now === 2) return;
      const late = at - fish.dip;
      if (late > spec.late) return;
      if (late < 0) {
        if (member.now === 0) { member.now = 2; state.bad.push(j); }
        return;
      }
      if (member.now === 0) { member.now = 1; member.speed = late; member.mask |= 1 << index; state.good.push(j); }
      // A stamp that arrives after the wire press may show the pull was quicker.
      member.speed = Math.min(member.speed, late);
      member.values[index] = Math.max(member.values[index], worth(spec, late));
    });
    if (index === spec.fish.length - 1 && state.members.every((member) => member.now === 1)) state.landed += 1;
    state.finished = tick + 1 >= spec.total || state.landed > 15;
  },

  publish(state, out) {
    out.shared.tick = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].now = member.now;
      out.player[j].speed = Math.min(255, member.speed);
      out.player[j].mask = member.mask;
      out.player[j].points = Math.round((member.values.reduce((sum, value) => sum + value, 0) / member.values.length) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => member.values.reduce((sum, value) => sum + value, 0) / spec.fish.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    return { act: spec.fish.some((fish) => tick === fish.dip + REACT) ? 1 : 0 };
  },
};
