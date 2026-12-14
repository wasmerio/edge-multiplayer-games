// Last Snowball: take one to three snowballs in turn with the neighbour; whoever takes the last one wins.
export const LEAD = 20;
export const TURN = 75;
export const REPLY = 33;
export const REPLY_AT = 15;
const TAIL = 25;
const FIRST = 14;
const GAP = 14;
const TURNS = 10;
// By level; level 0 is the practice: three left, take them all.
const PILES = [[3], [5, 6, 7], [9, 10, 11], [13, 14, 15]];
const ERRS = [0, 0.5, 0.25, 0];

// Where a tick falls: phase 0 the lead, 1 the cast's turn, 2 the neighbour's reply.
export function locate(tick) {
  if (tick < LEAD) return { turn: 0, phase: 0, cursor: tick };
  const at = (tick - LEAD) % (TURN + REPLY);
  const turn = Math.floor((tick - LEAD) / (TURN + REPLY));
  return at < TURN ? { turn, phase: 1, cursor: at } : { turn, phase: 2, cursor: at - TURN };
}

// What the neighbour takes from a pile after the given turn: the winning number, unless this turn is a slip.
export function reply(spec, turn, pile) {
  const best = pile % 4;
  const pick = spec.picks[turn % TURNS];
  if (best === 0) return Math.min(pick, pile);
  if (!spec.errs[turn % TURNS]) return best;
  const others = [1, 2, 3].filter((n) => n !== best && n <= pile);
  return others.length ? others[pick % others.length] : best;
}

const scoreOf = (member) => (member.result === 1 ? 0.6 : 0) + 0.4 * (member.smart / Math.max(1, member.turns));

export default {
  id: "last-snowball",
  category: "brain",
  verb: "Take the last snowball",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["pile", "count", "reply", "result", "smart", "greedy"],
  shared: ["turn", "phase", "cursor"],

  setup(rng, { level }) {
    const picks = Array.from({ length: TURNS }, () => rng.int(1, 3));
    const errs = Array.from({ length: TURNS }, () => (rng.next() < ERRS[level] ? 1 : 0));
    return { level, pile: rng.pick(PILES[level]), picks, errs };
  },

  start(spec, cast) {
    return {
      at: locate(0), tail: 0, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ pile: spec.pile, turn: -1, count: 0, presses: 0, reply: 0, result: 0, smart: 0, turns: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const at = locate(tick);
    state.at = at;
    state.members.forEach((member, j) => {
      if (member.result) return;
      if (at.phase === 1) {
        if (member.turn !== at.turn) Object.assign(member, { turn: at.turn, count: 0, presses: 0, reply: 0 });
        if (!input[j]?.tap || member.count >= member.pile) return;
        member.presses += 1;
        if (member.presses > 3) state.bad.push(j);
        else if (member.count < member.pile) { member.count += 1; state.good.push(j); }
      } else if (at.phase === 2 && member.turn === at.turn) {
        if (at.cursor === 0) {
          member.turns += 1;
          // No press forfeits the pile.
          if (member.count === 0) { member.result = 3; state.bad.push(j); return; }
          member.pile -= member.count;
          if (member.pile % 4 === 0 && member.presses <= 3) member.smart += 1;
          if (member.pile === 0) member.result = 1;
          else member.reply = reply(spec, at.turn, member.pile);
        } else if (at.cursor === REPLY_AT && member.reply) {
          member.pile -= member.reply;
          state.beat = true;
          if (member.pile === 0) { member.result = 2; state.bad.push(j); }
        }
      }
    });
    if (state.members.every((member) => member.result)) state.tail += 1;
  },

  publish(state, out) {
    out.shared.turn = state.at.turn;
    out.shared.phase = state.at.phase;
    out.shared.cursor = state.at.cursor;
    state.members.forEach((member, j) => {
      out.player[j].pile = member.pile;
      out.player[j].count = member.count;
      out.player[j].reply = member.reply;
      out.player[j].result = member.result;
      out.player[j].smart = member.smart;
      out.player[j].greedy = member.presses > 3 ? 1 : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state) {
    return state.members.reduce((sum, member) => sum + scoreOf(member), 0) / Math.max(1, state.members.length);
  },

  done: (state) => state.tail >= TAIL,

  perfect(spec, tick) {
    const at = locate(tick);
    if (at.phase !== 1) return { act: 0 };
    let pile = spec.pile;
    for (let turn = 0; turn < at.turn && pile > 0; turn++) {
      pile -= pile % 4 || 1;
      if (pile > 0) pile -= reply(spec, turn, pile);
    }
    const want = pile > 0 ? pile % 4 || 1 : 0;
    for (let i = 0; i < want; i++) if (at.cursor === FIRST + i * GAP) return { act: 1 };
    return { act: 0 };
  },
};
