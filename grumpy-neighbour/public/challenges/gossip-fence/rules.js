// Gossip Fence: each caroller's order is shown to somebody else, who must pass it on before the gate shuts.
export const GAP = 30;
const HOLD = 20;
const FIRST = 20;
const APART = 10;
// By level; level 0 is the practice: one slow round of ringing once or twice.
const ROUNDS = [1, 4, 5, 5];
const SPAN = [180, 165, 140, 140];
const KINDS = [
  ["ring"],
  ["ring", "ring", "hold", "off"],
  ["ring", "ring", "ring", "hold", "off"],
  ["ring", "both", "both", "hold", "off"],
];
const RINGS = [2, 2, 4, 3];
const TIMES = ["", "ONCE", "TWICE", "3 TIMES", "4 TIMES"];
const NAMES = ["Dasher", "Vixen", "Comet", "Cupid", "Donner", "Blitzen", "Prancer", "Rudolph"];

export const words = (order) => order.rings
  ? `RING ${TIMES[order.rings]}${order.hold ? ", THEN HOLD" : ""}`
  : order.hold ? "HOLD TO THE END" : "HANDS OFF";

function make(rng, kind, level) {
  if (kind === "off") return { rings: 0, hold: 0 };
  if (kind === "hold") return { rings: 0, hold: 1 };
  return { rings: rng.int(1, RINGS[level]), hold: kind === "both" ? 1 : 0 };
}

const period = (spec) => spec.span + GAP;

export default {
  id: "gossip-fence",
  category: "brain",
  verb: "Pass the order on",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["done", "taps", "held", "last"],
  shared: ["round", "cursor"],

  setup(rng, { level, cast = 1 }) {
    const size = Math.max(1, cast);
    // One dealt hand of kinds per member, so nobody gets HANDS OFF twice.
    const hands = Array.from({ length: size }, () => rng.shuffle(KINDS[level]));
    const rounds = [];
    for (let r = 0; r < ROUNDS[level]; r++) {
      const orders = hands.map((hand) => make(rng, hand[r % hand.length], level));
      const mine = words(orders[0]);
      const every = [{ rings: 1, hold: 0 }, { rings: 2, hold: 0 }, { rings: 3, hold: 0 }, { rings: 0, hold: 1 }, { rings: 0, hold: 0 }];
      const pool = (level ? every : every.slice(0, 3)).filter((order) => words(order) !== mine);
      const others = rng.shuffle(pool).slice(0, 2);
      const names = rng.shuffle(NAMES).slice(0, 2);
      // A lone performer reads three orders and finds their own among two decoys.
      rounds.push({ orders, decoys: others.map((order, i) => ({ name: names[i], order })), slot: rng.int(0, 2) });
    }
    return { level, span: SPAN[level], rounds };
  },

  start(spec, cast) {
    return {
      round: 0, cursor: 0, finished: false, beat: false, good: [], bad: [],
      total: Math.max(1, cast) * spec.rounds.length,
      members: Array.from({ length: cast }, () => ({ done: 0, taps: 0, held: 0, touched: false, last: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const round = Math.floor(tick / period(spec));
    if (round >= spec.rounds.length) { state.finished = true; return; }
    const cursor = tick - round * period(spec);
    state.round = round;
    state.cursor = cursor;
    state.beat = cursor === 0;
    const orders = spec.rounds[round].orders;
    state.members.forEach((member, j) => {
      const act = Boolean(input[j]?.act);
      const down = act && member.held === 0;
      member.held = act ? member.held + 1 : 0;
      if (cursor === 0) { member.taps = 0; member.touched = false; member.last = 0; }
      if (cursor < spec.span) {
        if (down) member.taps += 1;
        if (act && cursor >= 6) member.touched = true;
        return;
      }
      if (cursor > spec.span) return;
      const order = orders[j % orders.length];
      const holding = member.held >= HOLD;
      const ok = order.hold
        ? holding && (order.rings ? member.taps === order.rings + 1 : member.taps <= 1)
        : order.rings ? member.taps === order.rings && !holding : !member.touched;
      member.last = ok ? 1 : 2;
      if (ok) { member.done += 1; state.good.push(j); } else state.bad.push(j);
    });
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.cursor = state.cursor;
    state.members.forEach((member, j) => {
      out.player[j].done = member.done;
      out.player[j].taps = Math.min(255, member.taps);
      out.player[j].held = Math.min(255, member.held);
      out.player[j].last = member.last;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state) => state.members.reduce((sum, member) => sum + member.done, 0) / state.total,

  done: (state) => state.finished,

  perfect(spec, tick, j = 0) {
    const round = Math.floor(tick / period(spec));
    if (round < 0 || round >= spec.rounds.length) return { act: 0 };
    const at = tick - round * period(spec);
    const orders = spec.rounds[round].orders;
    const order = orders[j % orders.length];
    for (let i = 0; i < order.rings; i++) if (at === FIRST + i * APART) return { act: 1 };
    return { act: order.hold && at >= spec.span - 32 && at <= spec.span + 2 ? 1 : 0 };
  },
};
