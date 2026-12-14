// Rebuild the Snowman: move the snowballs one at a time onto the marked spot, never a big one on a small one.
const SPOTS = 3;
const LEAD = 20;
// By level; level 0 is the practice: two balls stacked on one spot, three moves.
const BALLS = [2, 3, 3, 3];
const PAR = [[3], [3, 4], [5, 6], [7]];
const SPARE = [2, 2, 2, 0];
const GAP = [15, 10, 10, 10];
const SLIDE = 0.12;
const FLOOR = 0.6;

// Ball 0 is the biggest. A position names the spot of every ball; within a spot the balls lie big to small.
export const decode = (code, balls) => Array.from({ length: balls }, (_, ball) => Math.floor(code / SPOTS ** ball) % SPOTS);
export const encode = (pos) => pos.reduce((sum, spot, ball) => sum + spot * SPOTS ** ball, 0);
// The smallest ball on a spot, or -1 for an empty one.
export const top = (pos, spot) => pos.lastIndexOf(spot);

function moves(pos) {
  const list = [];
  for (let from = 0; from < SPOTS; from++) {
    const ball = top(pos, from);
    if (ball < 0) continue;
    for (let to = 0; to < SPOTS; to++) if (to !== from && top(pos, to) < ball) list.push({ ball, from, to });
  }
  return list;
}
const after = (pos, move) => pos.map((spot, ball) => (ball === move.ball ? move.to : spot));

// How many moves every position is from the finished snowman.
function distances(balls, target) {
  const goal = encode(new Array(balls).fill(target));
  const far = { [goal]: 0 };
  const queue = [goal];
  for (let i = 0; i < queue.length; i++) {
    for (const move of moves(decode(queue[i], balls))) {
      const next = encode(after(decode(queue[i], balls), move));
      if (!(next in far)) { far[next] = far[queue[i]] + 1; queue.push(next); }
    }
  }
  return far;
}

const inPlace = (member, spec) => {
  let count = 0;
  while (count < spec.balls && member.pos[count] === spec.target && member.lift !== count) count += 1;
  return count;
};
const built = (member, spec) => inPlace(member, spec) === spec.balls;

export default {
  id: "rebuild-the-snowman",
  category: "brain",
  verb: "Rebuild the snowman",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pile", "count"],
  player: ["where", "lift", "moves", "nope", "built"],
  shared: [],

  setup(rng, { level }) {
    const balls = BALLS[level];
    const target = rng.int(0, SPOTS - 1);
    const far = distances(balls, target);
    const stacked = (code) => new Set(decode(code, balls)).size === 1;
    const start = rng.pick(Object.keys(far).map(Number).filter((code) => PAR[level].includes(far[code]) && (level > 0 || stacked(code))));
    // The shortest way home, as the spots a flawless player taps: lift, drop, lift, drop.
    const route = [];
    for (let pos = decode(start, balls); far[encode(pos)] > 0;) {
      const move = moves(pos).find((each) => far[encode(after(pos, each))] < far[encode(pos)]);
      route.push(move.from, move.to);
      pos = after(pos, move);
    }
    return { level, balls, target, start, par: route.length / 2, spare: SPARE[level], gap: GAP[level], route, hat: rng.int(0, 7) };
  },

  start(spec, cast) {
    return {
      spec,
      members: Array.from({ length: cast }, () => ({ pos: decode(spec.start, spec.balls), lift: -1, moves: 0, nope: 0, seen: -1 })),
      good: [], bad: [],
    };
  },

  step(state, spec, input) {
    state.good = [];
    state.bad = [];
    state.members.forEach((member, j) => {
      const pile = input[j]?.pile ?? 0;
      const count = input[j]?.count ?? 0;
      // The first counter seen is where this try begins: a tap left over from the last try is not played.
      if (member.seen < 0) { member.seen = count; return; }
      if (count === member.seen) return;
      member.seen = count;
      if (pile < 1 || pile > SPOTS || built(member, spec)) return;
      const spot = pile - 1;
      if (member.lift < 0) { member.lift = top(member.pos, spot); return; }
      const ball = member.lift;
      const home = member.pos[ball];
      if (spot !== home && top(member.pos, spot) > ball) { member.nope = (member.nope + 1) % 256; state.bad.push(j); return; }
      member.lift = -1;
      if (spot === home) return;
      member.pos[ball] = spot;
      member.moves += 1;
      state.good.push(j);
    });
  },

  publish(state, out) {
    state.members.forEach((member, j) => {
      // One more than the position: zero means nothing was published yet.
      out.player[j].where = encode(member.pos) + 1;
      out.player[j].lift = member.lift + 1;
      out.player[j].moves = Math.min(255, member.moves);
      out.player[j].nope = member.nope;
      out.player[j].built = built(member, state.spec) ? 1 : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => {
      if (!built(member, spec)) return (0.5 * inPlace(member, spec)) / spec.balls;
      return Math.max(FLOOR, 1 - SLIDE * Math.max(0, member.moves - spec.par - spec.spare));
    });
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state, spec) => state.members.every((member) => built(member, spec)),

  perfect(spec, tick) {
    const count = Math.max(0, Math.min(spec.route.length, Math.floor((tick - LEAD) / spec.gap) + 1));
    return { act: 0, pile: count > 0 ? spec.route[count - 1] + 1 : 0, count };
  },
};
