// Right Door: clues are dealt round the cast; together they leave one door, and everybody taps it.
export const COLOURS = ["RED", "BLUE", "GREEN", "GOLD"];
// A pick on the wire is round * TAG + door + 1, so a pick for an earlier round is never taken for this one.
export const TAG = 10;
// By level; level 0 is the practice: two doors and one clue.
const DOORS = [2, 4, 6, 8];
const ROUNDS = [1, 3, 3, 3];
const SPAN = [200, 250, 400, 400];
const REVEAL = [30, 40, 40, 40];
// How many clues are taken as they come before the strongest are taken.
const FREE = [0, 1, 2, 3];
const CYCLE = 30;

const has = (door, clue) => Boolean(door) && door[clue.attr] === clue.val;
function holds(clue, doors, i) {
  if (clue.kind === "is") return has(doors[i], clue);
  if (clue.kind === "not") return !has(doors[i], clue);
  if (clue.kind === "left") return has(doors[i + 1], clue);
  return has(doors[i - 1], clue) || has(doors[i + 1], clue);
}

const thing = (clue) => (clue.attr === "colour" ? `A ${COLOURS[clue.val]} DOOR` : `A DOOR WITH A ${clue.attr.toUpperCase()}`);
function words(clue) {
  if (clue.kind === "left") return `IS JUST LEFT OF ${thing(clue)}`;
  if (clue.kind === "next") return `IS NEXT TO ${thing(clue)}`;
  if (clue.attr === "colour") return `${clue.kind === "is" ? "IS" : "IS NOT"} ${COLOURS[clue.val]}`;
  return `${clue.val ? "HAS A" : "HAS NO"} ${clue.attr.toUpperCase()}`;
}

// Every clue that is true of the right door: the ones about its neighbours first, from level 2.
function pool(rng, doors, answer, level) {
  const own = doors[answer];
  const plain = [{ kind: "is", attr: "colour", val: own.colour }, { kind: "is", attr: "wreath", val: own.wreath }, { kind: "is", attr: "lamp", val: own.lamp }];
  COLOURS.forEach((_, val) => { if (val !== own.colour) plain.push({ kind: "not", attr: "colour", val }); });
  const near = [];
  if (level >= 2) for (const [kind, i] of [["left", answer + 1], ["next", answer + 1], ["next", answer - 1]]) {
    const door = doors[i];
    if (!door) continue;
    near.push({ kind, attr: "colour", val: door.colour });
    if (door.wreath) near.push({ kind, attr: "wreath", val: 1 });
    if (door.lamp) near.push({ kind, attr: "lamp", val: 1 });
  }
  return [...rng.shuffle(near), ...rng.shuffle(plain)];
}

// Clues are added until one door is left; each one rules out at least one door.
function deal(rng, doors, answer, level) {
  const all = pool(rng, doors, answer, level);
  const clues = [];
  let left = doors.map((_, i) => i);
  while (left.length > 1) {
    const after = (clue) => left.filter((i) => holds(clue, doors, i));
    const useful = all.filter((clue) => after(clue).length < left.length);
    const clue = clues.length < FREE[level] ? useful[0] : useful.reduce((best, each) => (after(each).length < after(best).length ? each : best));
    clues.push(clue);
    left = after(clue);
  }
  return clues.map(words);
}

function round(rng, level) {
  if (level === 0) {
    const [a, b] = rng.shuffle([0, 1, 2, 3]);
    const doors = rng.shuffle([{ colour: a, wreath: 1, lamp: rng.int(0, 1) }, { colour: b, wreath: 0, lamp: rng.int(0, 1) }]);
    return { doors, answer: doors.findIndex((door) => door.wreath === 1), clues: [words({ kind: "is", attr: "wreath", val: 1 })] };
  }
  // No two doors look the same, so colour, wreath and lamp always tell one apart.
  const kinds = Array.from({ length: 16 }, (_, k) => ({ colour: k >> 2, wreath: (k >> 1) & 1, lamp: k & 1 }));
  const doors = rng.shuffle(kinds).slice(0, DOORS[level]);
  const answer = rng.int(0, doors.length - 1);
  return { doors, answer, clues: deal(rng, doors, answer, level) };
}

export default {
  id: "right-door",
  category: "brain",
  verb: "Find the right door",
  cast: 3,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick"],
  player: ["pick", "right"],
  shared: ["round", "mode", "at"],

  setup(rng, { level, cast }) {
    return { level, cast, span: SPAN[level], reveal: REVEAL[level], rounds: Array.from({ length: ROUNDS[level] }, () => round(rng, level)) };
  },

  start(spec, cast) {
    return { round: 0, mode: 0, at: 0, members: Array.from({ length: cast }, () => ({ pick: -1, right: 0 })), good: [], bad: [], beat: false, finished: false };
  },

  step(state, spec, input) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    if (state.finished) return;
    const now = spec.rounds[state.round];
    state.at += 1;
    if (state.mode === 1) {
      if (state.at < spec.reveal) return;
      state.round += 1;
      state.mode = 0;
      state.at = 0;
      state.members.forEach((member) => { member.pick = -1; });
      state.finished = state.round >= spec.rounds.length;
      return;
    }
    state.members.forEach((member, j) => {
      const door = (input[j]?.pick || 0) - state.round * TAG - 1;
      if (door < 0 || door >= now.doors.length || door === member.pick) return;
      member.pick = door;
      state.beat = true;
    });
    const first = state.members[0]?.pick ?? -1;
    const agreed = first >= 0 && state.members.every((member) => member.pick === first);
    if (state.at < spec.span && !agreed) return;
    state.members.forEach((member, j) => {
      if (member.pick === now.answer) { member.right += 1; state.good.push(j); } else state.bad.push(j);
    });
    state.mode = 1;
    state.at = 0;
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.mode = state.mode;
    out.shared.at = state.at;
    state.members.forEach((member, j) => {
      out.player[j].pick = member.pick + 1;
      out.player[j].right = member.right;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const right = state.members.reduce((sum, member) => sum + member.right, 0);
    return right / Math.max(1, state.members.length * spec.rounds.length);
  },

  done: (state) => state.finished,

  // The round is not known from the tick, so the flawless player names each round's door in turn.
  perfect(spec, tick) {
    const index = Math.floor(Math.max(0, tick) / CYCLE) % spec.rounds.length;
    return { act: 0, pick: index * TAG + spec.rounds[index].answer + 1 };
  },
};
