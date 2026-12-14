// Cookie Jar: a heap of cookies flashes up, then a counter climbs and each caroller presses at their guess.
const LEAD = 15;
const GAP = 6;
// How far back a guest's number may lie behind the host's counter, in ticks.
const LAG = 20;
// By level; level 0 is the practice: a handful of cookies, a long look, a slow counter.
const COUNT = [[4, 6], [10, 18], [15, 28], [20, 36]];
const STARS = [[0, 0], [0, 0], [0, 0], [6, 12]];
const FLASH = [60, 45, 36, 30];
const PER = [13, 9, 7, 6];
const TOP = [10, 25, 36, 48];
const TAIL = [30, 45, 45, 45];
export const GRID = { cols: 11, rows: 5 };

// The number on the counter at a tick; 0 before it starts.
export const shown = (spec, tick) => (tick < spec.from ? 0 : Math.min(spec.top, Math.floor((tick - spec.from) / spec.per) + 1));

const answers = (state) => state.members.filter((member) => member.guess > 0);
const mean = (list) => list.reduce((sum, member) => sum + member.guess, 0) / Math.max(1, list.length);

export default {
  id: "cookie-jar",
  category: "brain",
  verb: "Guess how many",
  cast: "all",
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["guess"],
  player: ["guess"],
  shared: ["t", "n", "over", "avg", "said"],

  setup(rng, { level }) {
    const count = rng.int(COUNT[level][0], COUNT[level][1]);
    const stars = rng.int(STARS[level][0], STARS[level][1]);
    const cells = rng.shuffle(Array.from({ length: GRID.cols * GRID.rows }, (_, i) => i)).slice(0, count + stars);
    const spots = cells.map((cell, i) => ({ cell, dx: rng.int(-5, 5), dy: rng.int(-4, 4), star: i >= count ? 1 : 0 }));
    const from = LEAD + FLASH[level] + GAP;
    return { level, count, stars, spots, lead: LEAD, flash: FLASH[level], from, per: PER[level], top: TOP[level], until: from + TOP[level] * PER[level], tail: TAIL[level] };
  },

  start(spec, cast) {
    return { tick: 0, n: 0, over: -1, members: Array.from({ length: cast }, () => ({ guess: 0 })), good: [], beat: false };
  },

  step(state, spec, input, tick) {
    state.tick = tick;
    state.n = shown(spec, tick);
    state.good = [];
    state.beat = tick === spec.lead;
    if (state.over >= 0) return;
    if (tick >= spec.until) { state.over = tick; state.beat = true; return; }
    const n = shown(spec, tick);
    if (n === 0) return;
    state.members.forEach((member, j) => {
      if (member.guess || !input[j]?.tap) return;
      const sent = input[j].guess || 0;
      member.guess = sent >= Math.max(1, shown(spec, tick - LAG)) && sent <= n ? sent : n;
      state.good.push(j);
    });
    if (state.members.every((member) => member.guess > 0)) { state.over = tick; state.beat = true; }
  },

  publish(state, out) {
    const said = answers(state);
    out.shared.t = state.tick;
    out.shared.n = state.n;
    out.shared.over = state.over >= 0 ? 1 : 0;
    out.shared.said = said.length;
    // The party's average is kept back until the jar is opened.
    out.shared.avg = state.over >= 0 ? Math.round(mean(said) * 10) : 0;
    state.members.forEach((member, j) => { out.player[j].guess = member.guess; });
    for (const j of state.good) out.good(j);
    if (state.beat) out.beat();
  },

  // Nothing shows on the bar before the jar is opened: a guess is not graded while others still think.
  score(state, spec) {
    const said = answers(state);
    if (state.over < 0 || said.length === 0) return 0;
    const off = Math.max(0, Math.abs(mean(said) - spec.count) - 0.5) / spec.count;
    return Math.max(0, Math.min(1, 1 - off * 1.6)) * (said.length / state.members.length);
  },

  done: (state, spec) => state.over >= 0 && state.tick - state.over >= spec.tail,

  perfect(spec, tick) {
    const at = spec.from + (spec.count - 1) * spec.per + Math.floor(spec.per / 2);
    return { act: tick === at ? 1 : 0, guess: shown(spec, tick) };
  },
};
