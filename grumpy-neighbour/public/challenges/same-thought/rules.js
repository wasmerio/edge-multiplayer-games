// Same Thought: a question, then pictures; the cast scores when everyone taps the same picture.
// Each row: the question, the usual answer, then five others.
const EASY = [
  ["What goes on top of the tree?", "⭐ Star", "🧦 Sock", "🥕 Carrot", "🧤 Mitten", "🍪 Cookie", "👢 Boot"],
  ["What pulls the sleigh?", "🦌 Reindeer", "🐧 Penguin", "🐈 Cat", "🐻 Bear", "🐑 Sheep", "🦉 Owl"],
  ["What is a snowman's nose?", "🥕 Carrot", "🍌 Banana", "🔔 Bell", "🍬 Candy", "🔑 Key", "🍄 Mushroom"],
  ["What hangs by the chimney?", "🧦 Stocking", "👢 Boot", "🎩 Hat", "🧣 Scarf", "🧤 Mitten", "👔 Tie"],
  ["What do you leave out for Santa?", "🍪 Cookies", "🍕 Pizza", "🥦 Broccoli", "🍋 Lemon", "🧀 Cheese", "🌽 Corn"],
  ["What rings on the sleigh?", "🔔 Bells", "🥁 Drum", "🎺 Trumpet", "🎸 Guitar", "🎻 Violin", "🎹 Piano"],
];
const VAGUE = [
  ["The best winter drink?", "☕ Cocoa", "🍵 Tea", "🥛 Milk", "🧃 Juice", "🍲 Soup", "💧 Water"],
  ["The best present?", "🧸 Teddy", "📚 Book", "🧦 Socks", "🚲 Bike", "🎮 Game", "🍫 Chocolate"],
  ["The cosiest thing to wear?", "🧣 Scarf", "🧤 Mittens", "🧦 Socks", "🎩 Hat", "🧥 Coat", "👢 Boots"],
  ["The best Christmas treat?", "🍪 Cookie", "🍫 Chocolate", "🍬 Candy", "🍰 Cake", "🥧 Pie", "🍩 Doughnut"],
  ["The best animal in the snow?", "🐧 Penguin", "🦌 Reindeer", "🐻 Bear", "🦊 Fox", "🦉 Owl", "🐇 Rabbit"],
  ["The most fun in the snow?", "⛄ Snowman", "🛷 Sledge", "🎿 Skis", "🏒 Hockey", "🏂 Snowboard", "🎣 Fishing"],
  ["The best carol instrument?", "🔔 Bells", "🥁 Drum", "🎺 Trumpet", "🎸 Guitar", "🎻 Violin", "🎹 Piano"],
];
// By level: the pool, questions, pictures, and the ticks to think, to pick and to see the reveal. Level 0 is the trial.
const LEVELS = [[EASY, 1, 4, 30, 150, 50], [EASY, 4, 4, 60, 105, 55], [VAGUE, 5, 4, 45, 85, 45], [VAGUE, 5, 6, 40, 75, 45]];
// A pick that left its device as the count ended still counts.
const GRACE = 6;

function judge(state, round) {
  const solo = state.members.length === 1;
  const votes = round.options.map((_, i) => state.members.filter((member) => member.pick === i + 1).length);
  const most = Math.max(...votes);
  // Alone, the usual answer stands in for the other minds.
  state.top = solo ? round.usual + 1 : most >= 2 ? votes.indexOf(most) + 1 : 0;
  state.most = solo ? 0 : most;
  state.members.forEach((member, j) => {
    member.same = member.pick !== 0 && member.pick === state.top ? 1 : 0;
    (member.same ? state.good : state.bad).push(j);
  });
  state.points += solo ? state.members[0].same : Math.max(0, most - 1) / (state.members.length - 1);
}

export default {
  id: "same-thought",
  category: "brain",
  verb: "Pick the same picture",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick"],
  player: ["pick", "same"],
  shared: ["q", "phase", "left", "top", "most"],

  setup(rng, { level }) {
    const [pool, count, pictures, think, pick, reveal] = LEVELS[level];
    const rounds = rng.shuffle(pool).slice(0, count).map(([text, usual, ...others]) => {
      const options = rng.shuffle([usual, ...rng.shuffle(others).slice(0, pictures - 1)]);
      return { text, options, usual: options.indexOf(usual) };
    });
    return { level, think, pick, reveal, span: think + pick + reveal, rounds, total: (think + pick + reveal) * count };
  },

  start(spec, cast) {
    return {
      members: Array.from({ length: cast }, () => ({ pick: 0, same: 0 })),
      q: 0, phase: 0, left: spec.think, top: 0, most: 0, points: 0, judged: false, good: [], bad: [], finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const q = Math.min(spec.rounds.length - 1, Math.floor(tick / spec.span));
    const at = tick - q * spec.span;
    const close = spec.think + spec.pick;
    if (q !== state.q) {
      state.members.forEach((member) => { member.pick = 0; member.same = 0; });
      state.top = 0;
      state.most = 0;
      state.judged = false;
    }
    state.q = q;
    state.phase = at < spec.think ? 0 : at < close + GRACE ? 1 : 2;
    state.left = Math.max(0, state.phase === 0 ? spec.think - at : state.phase === 1 ? close - at : spec.span - at);
    const round = spec.rounds[q];
    if (state.phase === 1) {
      state.members.forEach((member, j) => {
        const value = input[j]?.pick || 0;
        if (value >= 1 && value <= round.options.length) member.pick = value;
      });
    }
    if (state.phase === 2 && !state.judged) { state.judged = true; judge(state, round); }
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.q = state.q;
    out.shared.phase = state.phase;
    out.shared.left = state.left;
    out.shared.top = state.top;
    out.shared.most = state.most;
    state.members.forEach((member, j) => {
      out.player[j].pick = member.pick;
      out.player[j].same = member.same;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score: (state, spec) => Math.min(1, state.points / spec.rounds.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const q = Math.floor(tick / spec.span);
    const at = tick - q * spec.span;
    const round = spec.rounds[q];
    const picking = round && at >= spec.think + 8 && at < spec.think + spec.pick + GRACE;
    return { act: 0, pick: picking ? round.usual + 1 : 0 };
  },
};
