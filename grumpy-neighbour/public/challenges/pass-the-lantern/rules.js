// Pass the Lantern: the lantern is lit while exactly one hand holds it; a hand that holds too long freezes, so it is passed on.
export const LEAD = 20;
export const GHOST = -1;
const EARLY = 3;
const GRAB = 5;
// By level; level 0 is the practice: one slow handover.
const FREEZE = [90, 90, 78, 66];
const OVERLAP = [20, 18, 18, 18];
const TURN = [[56, 60], [40, 60], [34, 50], [30, 38]];
const END = 840;

// Which turn a tick falls in; before the first turn it is the first, after the last it is the last.
export function turnAt(spec, tick) {
  const index = spec.turns.findIndex((turn) => tick < turn.to);
  return index < 0 ? spec.turns.length - 1 : index;
}

// At level 3 only the named hand, and its neighbours around a handover, may hold.
const allowed = (spec, index, tick, j) => {
  const turn = spec.turns[index];
  return turn.who === j
    || (spec.turns[index - 1]?.who === j && tick < turn.from + spec.overlap + 6)
    || (spec.turns[index + 1]?.who === j && tick >= turn.to - spec.overlap);
};

export default {
  id: "pass-the-lantern",
  category: "fingers",
  verb: "Pass the lantern",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["hold", "cold", "frozen"],
  shared: ["tick", "turn", "lit", "ghost", "good", "all"],

  setup(rng, { level, cast }) {
    // Alone, the neighbour's own hand takes every other turn.
    const hands = cast === 1 ? [0, GHOST] : Array.from({ length: cast }, (_, j) => j);
    const [lo, hi] = TURN[level];
    const limit = level === 0 ? (cast === 1 ? 3 : 2) : 99;
    const turns = [];
    let who = level === 0 ? 0 : rng.int(0, hands.length - 1);
    let at = LEAD;
    while (turns.length < limit && at + hi <= END) {
      const span = hands[who] === GHOST ? Math.ceil(hi / 2) + 14 : rng.int(lo, hi);
      turns.push({ who: hands[who], from: at, to: at + span });
      at += span;
      who = (who + (level === 3 && hands.length > 2 ? rng.int(1, hands.length - 1) : 1)) % hands.length;
    }
    return { level, freeze: FREEZE[level], overlap: OVERLAP[level], strict: level === 3, turns, total: at };
  },

  start(spec, cast) {
    return {
      hands: Array.from({ length: cast }, () => ({ cold: 0, frozen: false, hold: false })),
      tick: 0, turn: 0, lit: false, ghost: false, taken: true, over: 0, sole: -1, lighted: 0, counted: 0,
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (tick >= spec.total) { state.finished = true; return; }
    const index = turnAt(spec, tick);
    const turn = spec.turns[index];
    state.tick = tick;
    state.turn = index;
    if (tick === turn.from) { state.beat = true; state.sole = -1; }

    const holding = [];
    state.hands.forEach((hand, j) => {
      const act = Boolean(input[j]?.act);
      // Every fresh grab chills the hand, so fumbling with the button freezes it.
      hand.cold = act ? Math.min(spec.freeze, hand.cold + (input[j].tap ? GRAB : 1)) : Math.max(0, hand.cold - 2);
      if (hand.cold >= spec.freeze && !hand.frozen) { hand.frozen = true; state.bad.push(j); }
      else if (hand.cold === 0) hand.frozen = false;
      hand.hold = act && !hand.frozen;
      if (hand.hold) holding.push(j);
    });

    // The neighbour's hand holds through its turn and waits a moment for the caroller to take over.
    const own = turn.who === GHOST && tick >= turn.from;
    if (own) state.taken = false;
    else if (holding.length) state.taken = true;
    state.ghost = own || (spec.turns[index - 1]?.who === GHOST && !state.taken && tick < turn.from + spec.overlap + 4);

    const count = holding.length + (state.ghost ? 1 : 0);
    state.over = count >= 2 ? state.over + 1 : 0;
    let lit = count === 1 || (count >= 2 && state.over <= spec.overlap);
    if (lit && spec.strict) lit = holding.every((j) => allowed(spec, index, tick, j));
    state.lit = lit;
    if (tick < LEAD || (state.ghost && holding.length === 0)) return;
    state.counted += 1;
    if (!lit) return;
    state.lighted += 1;
    if (holding.length === 1 && holding[0] !== state.sole) { state.sole = holding[0]; state.good.push(holding[0]); }
  },

  publish(state, out) {
    out.shared.tick = state.tick;
    out.shared.turn = state.turn;
    out.shared.lit = state.lit ? 1 : 0;
    out.shared.ghost = state.ghost ? 1 : 0;
    out.shared.good = state.lighted;
    out.shared.all = state.counted;
    state.hands.forEach((hand, j) => {
      out.player[j].hold = hand.hold ? 1 : 0;
      out.player[j].cold = hand.cold;
      out.player[j].frozen = hand.frozen ? 1 : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state) => (state.counted ? state.lighted / state.counted : 0),

  done: (state) => state.finished,

  perfect(spec, tick, j) {
    return { act: spec.turns.some((turn) => turn.who === j && tick >= turn.from - EARLY && tick < turn.to + EARLY) ? 1 : 0 };
  },
};
