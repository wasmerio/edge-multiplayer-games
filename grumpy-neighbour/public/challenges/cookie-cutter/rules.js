// Cookie Cutter: a biscuit of squares on the board; one cutter of several is the same shape turned round.
// By level; level 0 is the trial: one L of three squares against a bar and a square.
const SIZE = [3, 4, 5, 6];
const OPTIONS = [3, 3, 3, 4];
const ROUNDS = [1, 4, 4, 4];
const SPAN = [200, 110, 106, 102];
const THINK = 30;
const TAIL = 25;
// A pick counts once it has stayed the same this many ticks, so noise picks nothing.
const STEADY = 3;
const ELL = [[0, 0], [0, 1], [1, 1]];
const BAR = [[0, 0], [1, 0], [2, 0]];
const BLOCK = [[0, 0], [1, 0], [0, 1], [1, 1]];

const tidy = (cells) => {
  const left = Math.min(...cells.map((cell) => cell[0]));
  const top = Math.min(...cells.map((cell) => cell[1]));
  return cells.map(([x, y]) => [x - left, y - top]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
};
const turn = (cells, times) => {
  let out = cells;
  for (let i = 0; i < times; i++) out = out.map(([x, y]) => [-y, x]);
  return tidy(out);
};
const flip = (cells) => tidy(cells.map(([x, y]) => [-x, y]));
const key = (cells) => cells.join(";");
// One name for a shape however it is turned.
const nameOf = (cells) => [0, 1, 2, 3].map((times) => key(turn(cells, times))).sort()[0];

function grow(rng, size) {
  const cells = [[0, 0]];
  while (cells.length < size) {
    const [x, y] = rng.pick(cells);
    const [dx, dy] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    if (!cells.some((cell) => cell[0] === x + dx && cell[1] === y + dy)) cells.push([x + dx, y + dy]);
  }
  return tidy(cells);
}

function makeRound(rng, level) {
  let shape = turn(ELL, rng.int(0, 3));
  // A real round's biscuit looks different after a quarter turn, and from level 2 differs from its mirror image.
  if (level > 0) do shape = grow(rng, SIZE[level]); while (key(turn(shape, 1)) === key(shape) || (level >= 2 && nameOf(flip(shape)) === nameOf(shape)));
  const same = rng.pick([1, 2, 3].filter((times) => key(turn(shape, times)) !== key(shape)));
  const others = level === 0 ? [turn(BAR, rng.int(0, 1)), BLOCK] : [];
  const used = new Set([nameOf(shape), nameOf(flip(shape))]);
  if (level >= 2) others.push(turn(flip(shape), rng.int(0, 3)));
  while (others.length < OPTIONS[level] - 1) {
    const other = grow(rng, SIZE[level]);
    if (used.has(nameOf(other))) continue;
    used.add(nameOf(other)).add(nameOf(flip(other)));
    others.push(other);
  }
  const options = rng.shuffle([turn(shape, same), ...others]);
  return { shape, options, answer: options.findIndex((cells) => nameOf(cells) === nameOf(shape)) };
}

export default {
  id: "cookie-cutter",
  category: "brain",
  verb: "Find the turned cutter",
  cast: 1,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: ["pick"],
  player: ["right", "choice", "mark"],
  shared: ["round", "cursor"],

  setup(rng, { level }) {
    const rounds = Array.from({ length: ROUNDS[level] }, () => makeRound(rng, level));
    return { level, span: SPAN[level], rounds, total: SPAN[level] * rounds.length };
  },

  start(spec, cast) {
    return {
      round: 0, cursor: 0, rest: 0, finished: false, beat: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ right: 0, round: -1, choice: 0, mark: 0, seen: 0, steady: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const last = spec.rounds.length - 1;
    const round = Math.min(last, Math.floor(tick / spec.span));
    state.beat = tick > 0 && tick < spec.total && tick % spec.span === 0;
    state.round = round;
    state.cursor = Math.min(spec.span, tick - round * spec.span);
    state.members.forEach((member, j) => {
      const pick = input[j]?.pick ?? 0;
      member.steady = pick > 0 && pick === member.seen ? member.steady + 1 : 1;
      member.seen = pick;
      if (member.round !== round) { member.choice = 0; member.mark = 0; }
      // The pick carries its round, so a late tap never answers the next biscuit.
      if (member.round === round || member.steady < STEADY || pick < 1 || (pick - 1) >> 2 !== round) return;
      const option = (pick - 1) & 3;
      if (option >= spec.rounds[round].options.length) return;
      member.round = round;
      member.choice = option + 1;
      if (option === spec.rounds[round].answer) { member.right += 1; member.mark = 1; state.good.push(j); }
      else { member.mark = 2; state.bad.push(j); }
    });
    if (state.members.every((member) => member.round === last)) state.rest += 1;
    state.finished = tick >= spec.total - 1 || state.rest > TAIL;
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.cursor = state.cursor;
    state.members.forEach((member, j) => {
      out.player[j].right = member.right;
      out.player[j].choice = member.choice;
      out.player[j].mark = member.mark;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const sum = state.members.reduce((total, member) => total + member.right, 0);
    return sum / (spec.rounds.length * Math.max(1, state.members.length));
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const round = Math.floor(tick / spec.span);
    if (round < 0 || round >= spec.rounds.length || tick - round * spec.span < THINK) return { act: 0, pick: 0 };
    return { act: 0, pick: round * 4 + spec.rounds[round].answer + 1 };
  },
};
