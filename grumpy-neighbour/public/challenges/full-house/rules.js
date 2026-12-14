// Full House: guests walk into the house and out again; when the door shuts the cast taps how many are inside.
const LEAD = 12;
const SHUT = 8;
const GRACE = 6;
const REVEAL = 24;
const FULL = 9;
// By level; level 0 is the practice: two in, one out, slowly.
const ROUNDS = [1, 3, 4, 4];
const EVENTS = [2, 3, 4, 5];
const GROUP = [2, 2, 3, 3];
const MOVE = [45, 36, 26, 22];
const GAP = [45, 36, 26, 15];
const ASK = [90, 75, 60, 60];

// Where a challenge tick falls: which round, how far along, and watching (0), answering (1) or after (2).
export function locate(spec, tick) {
  const index = Math.min(spec.rounds.length - 1, Math.floor(tick / spec.span));
  const cursor = tick - index * spec.span;
  return { index, cursor, mode: cursor < spec.open ? 0 : cursor < spec.open + spec.ask ? 1 : 2 };
}

export default {
  id: "full-house",
  category: "brain",
  verb: "Count who is inside",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick"],
  player: ["said", "right", "mark"],
  shared: ["round", "mode", "cursor"],

  setup(rng, { level }) {
    let inside = 0;
    const rounds = [];
    for (let r = 0; r < ROUNDS[level]; r++) {
      const events = [];
      for (let i = 0; i < EVENTS[level]; i++) {
        const n = level === 0 ? 2 - i : rng.int(1, GROUP[level]);
        const leave = level === 0 ? i === 1 : inside >= n && (inside + n > FULL || rng.next() < 0.4);
        inside += leave ? -n : n;
        // At level 3 every other group uses the back door, so two groups can be on their way at once.
        events.push({ at: LEAD + i * GAP[level], n: leave ? -n : n, door: level === 3 ? i % 2 : 0, look: rng.int(0, 7) });
      }
      rounds.push({ events, answer: inside });
    }
    const open = LEAD + (EVENTS[level] - 1) * GAP[level] + MOVE[level] + SHUT;
    const span = open + ASK[level] + REVEAL;
    return { level, move: MOVE[level], open, ask: ASK[level], span, rounds, total: rounds.length * span };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0), judged: -1, endAt: spec.total,
      members: Array.from({ length: cast }, () => ({ round: -1, said: 0, right: 0, mark: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (tick >= state.endAt) { state.finished = true; return; }
    const at = locate(spec, tick);
    state.at = at;
    const round = spec.rounds[at.index];
    state.beat = round.events.some((event) => event.at === at.cursor);
    if (at.mode === 0) return;
    const late = at.cursor >= spec.open + spec.ask + GRACE;
    state.members.forEach((member, j) => {
      if (member.round !== at.index) Object.assign(member, { round: at.index, said: 0, mark: 0 });
      const pick = input[j]?.pick ?? 0;
      if (!member.said && !late && state.judged !== at.index && pick >= 1 && pick <= FULL + 1) member.said = pick;
    });
    if (state.judged === at.index || !(late || state.members.every((member) => member.said))) return;
    state.judged = at.index;
    state.members.forEach((member, j) => {
      const right = member.said - 1 === round.answer;
      member.mark = right ? 1 : 2;
      if (right) member.right += 1;
      (right ? state.good : state.bad).push(j);
    });
    if (at.index === spec.rounds.length - 1) state.endAt = Math.min(spec.total, tick + REVEAL);
  },

  publish(state, out) {
    out.shared.round = state.at.index;
    out.shared.mode = state.at.mode === 0 ? 0 : state.judged === state.at.index ? 2 : 1;
    out.shared.cursor = state.at.cursor;
    state.members.forEach((member, j) => {
      const now = member.round === state.at.index && state.at.mode > 0;
      out.player[j].said = now ? member.said : 0;
      out.player[j].right = member.right;
      out.player[j].mark = now ? member.mark : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => member.right / spec.rounds.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = locate(spec, tick);
    return { act: 0, pick: at.mode === 1 && at.cursor >= spec.open + 4 ? spec.rounds[at.index].answer + 1 : 0 };
  },
};
