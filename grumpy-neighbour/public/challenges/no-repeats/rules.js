// No Repeats: in seat order each caroller picks a gift nobody has picked yet, and the cards shuffle after every turn.
// By level; level 0 is the trial: four cards, three slow picks, and the view dims what was picked.
const CARDS = [4, 9, 12, 12];
const PICKS = [3, 6, 8, 10];
const SPAN = [70, 84, 72, 64];
const LIVES = [3, 3, 2, 1];
const PICTURES = 12;
const THINK = 10;
const CLOSE = 14;
const STEADY = 3;
export const RESULT = { NONE: 0, FRESH: 1, REPEAT: 2, SLOW: 3 };

// A pick on the wire: the turn it belongs to in the high bits, the card (1 to 12) in the low four.
const tagOf = (turn) => (turn % 15) + 1;
export const encode = (turn, card) => tagOf(turn) * 16 + card;

export default {
  id: "no-repeats",
  category: "brain",
  verb: "Pick a new gift",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick"],
  player: ["fresh", "slips"],
  shared: ["turn", "at", "mask", "hits", "slips", "result", "card", "fresh"],

  setup(rng, { level, cast }) {
    const cards = CARDS[level];
    const turns = level ? Math.max(PICKS[level], Math.min(cast, cards - 1)) : PICKS[0];
    const ids = Array.from({ length: cards }, (_, i) => i + 1);
    return {
      level, cards, turns, span: SPAN[level], lives: LIVES[level], close: CLOSE, alike: level === 3,
      // Which picture each card shows, where each card lies on every turn, and one flawless order of picks.
      deck: rng.shuffle(Array.from({ length: PICTURES }, (_, i) => i)).slice(0, cards),
      orders: Array.from({ length: turns }, () => rng.shuffle(ids)),
      path: rng.shuffle(ids).slice(0, turns),
    };
  },

  start(spec, cast) {
    return {
      turn: -1, at: 0, mask: 0, hits: 0, slips: 0, fresh: 0, result: RESULT.NONE, card: 0, seen: 0, count: 0,
      members: Array.from({ length: cast }, () => ({ fresh: 0, slips: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (state.finished) return;
    const turn = Math.floor(tick / spec.span);
    if (turn !== state.turn) {
      if (turn >= spec.turns || state.slips >= spec.lives) { state.finished = true; return; }
      Object.assign(state, { turn, result: RESULT.NONE, card: 0, seen: 0, count: 0, beat: true });
    }
    state.at = tick - turn * spec.span;
    if (state.result) return;
    const j = turn % state.members.length;
    const member = state.members[j];
    const slip = (result) => { state.result = result; state.slips += 1; member.slips += 1; state.bad.push(j); };
    if (state.at >= spec.span - CLOSE) { slip(RESULT.SLOW); return; }
    const value = input[j]?.pick ?? 0;
    const card = value & 15;
    if (value >> 4 !== tagOf(turn) || card < 1 || card > spec.cards) { state.seen = 0; state.count = 0; return; }
    // A pick counts once it has stood still for a few ticks: noise on the wire picks nothing.
    state.count = value === state.seen ? state.count + 1 : 1;
    state.seen = value;
    if (state.count < STEADY) return;
    state.card = card;
    const bit = 1 << (card - 1);
    if (state.mask & bit) { slip(RESULT.REPEAT); return; }
    state.mask |= bit;
    state.hits |= 1 << turn;
    state.result = RESULT.FRESH;
    state.fresh += 1;
    member.fresh += 1;
    state.good.push(j);
  },

  publish(state, out) {
    out.shared.turn = Math.max(0, state.turn);
    out.shared.at = state.at;
    out.shared.mask = state.mask;
    out.shared.hits = state.hits;
    out.shared.slips = state.slips;
    out.shared.result = state.result;
    out.shared.card = state.card;
    out.shared.fresh = state.fresh;
    state.members.forEach((member, j) => {
      out.player[j].fresh = member.fresh;
      out.player[j].slips = Math.min(255, member.slips);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => Math.min(1, state.fresh / spec.turns),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const turn = Math.floor(tick / spec.span);
    const at = tick - turn * spec.span;
    return { act: 0, pick: turn < spec.turns && at >= THINK ? encode(turn, spec.path[turn]) : 0 };
  },
};
