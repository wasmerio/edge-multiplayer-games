// One by One: the cast counts up to a target, one press per number, and nobody may press over anybody else.
const FIRST = 6;
const MARGIN = 9;
const TABLE = 40;
// By level; level 0 is the practice: count to three, and a clash costs nothing.
const TARGET = [3, 6, 8, 10];
const WINDOW = [15, 15, 18, 20];
const PAW = [15, 15, 12, 10];
const COST = [0, 1, 1, 0];
const CAP = [240, 0, 0, 0];

// The lamp that stays dark for this number: one of those still waiting in the lap, when two or more wait.
function darkOf(spec, gone, turn) {
  const waiting = gone.flatMap((went, m) => (went ? [] : [m]));
  return waiting.length < 2 ? -1 : waiting[spec.picks[turn % TABLE] % waiting.length];
}

const lap = (gone, who) => { gone[who] = true; if (gone.every(Boolean)) gone.fill(false); };

export default {
  id: "one-by-one",
  category: "brain",
  verb: "Count one by one",
  cast: "all",
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: [],
  player: ["gone"],
  shared: ["count", "best", "dark", "cat", "paw", "clash", "last"],

  setup(rng, { level, cast }) {
    const hush = WINDOW[level];
    const spec = {
      level, cast, hush, target: TARGET[level], paw: PAW[level], cost: COST[level], cap: CAP[level], gap: hush + MARGIN,
      picks: Array.from({ length: TABLE }, () => rng.int(0, 5039)),
      delays: Array.from({ length: TABLE }, () => rng.int(hush + MARGIN, hush + MARGIN + 10)),
      plan: [],
    };
    // A flawless round: the cat counts whenever it may, else the first performer whose lamp is lit.
    const cat = cast <= 2 ? cast : -1;
    const gone = new Array(cast + (cat < 0 ? 0 : 1)).fill(false);
    let tick = FIRST;
    for (let turn = 0; turn < spec.target; turn++) {
      const dark = darkOf(spec, gone, turn);
      const who = cat >= 0 && !gone[cat] && dark !== cat ? cat : gone.findIndex((went, m) => !went && m !== dark);
      tick += who === cat ? spec.delays[turn % TABLE] : spec.gap;
      if (who !== cat) spec.plan.push({ tick, who });
      lap(gone, who);
    }
    return spec;
  },

  start(spec, cast) {
    const cat = cast <= 2 ? cast : -1;
    const gone = new Array(cast + (cat < 0 ? 0 : 1)).fill(false);
    return {
      cast, cat, gone, last: gone.map(() => -99), turn: 0, dark: darkOf(spec, gone, 0), since: FIRST,
      count: 0, best: 0, call: null, who: -1, clashAt: -99, tick: 0, paw: 0,
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    if (state.finished) return;
    const heard = (at) => tick - at < spec.hush;
    // A number stands once nobody has pressed over it.
    if (!state.call || !heard(state.call.tick)) state.best = Math.max(state.best, state.count);
    if (state.best >= spec.target) { state.finished = true; return; }
    const open = (m) => !state.gone[m] && m !== state.dark;
    const wait = () => (state.cat >= 0 && open(state.cat) ? state.since + spec.delays[state.turn % TABLE] - tick : -1);

    const taps = [];
    for (let j = 0; j < state.cast; j++) if (input[j]?.tap) taps.push(j);
    if (wait() === 0) taps.push(state.cat);
    let clash = false;
    let caller = -1;
    for (const m of taps) {
      const over = taps.length > 1 || state.last.some((at, other) => other !== m && heard(at));
      if (open(m)) { if (over) clash = true; else caller = m; }
      else if (state.call && state.call.who !== m && heard(state.call.tick)) clash = true;
    }
    for (const m of taps) state.last[m] = tick;

    if (clash) {
      if (state.call && heard(state.call.tick)) { state.count = Math.max(0, state.count - 1); state.gone[state.call.who] = false; }
      state.count = spec.level === 3 ? 0 : Math.max(0, state.count - spec.cost);
      if (spec.level === 3) state.gone.fill(false);
      state.call = null;
      state.clashAt = tick;
      state.bad = taps.filter((m) => m < state.cast);
    } else if (caller >= 0) {
      state.count += 1;
      lap(state.gone, caller);
      state.call = { tick, who: caller };
      state.who = caller;
      if (caller === state.cat) state.beat = true; else state.good.push(caller);
    }
    if (clash || caller >= 0) {
      state.turn += 1;
      state.since = tick;
      state.dark = darkOf(spec, state.gone, state.turn);
    }
    const left = wait();
    state.paw = left > 0 && left <= spec.paw ? left : 0;
    if (spec.cap && tick + 1 >= spec.cap) state.finished = true;
  },

  publish(state, out) {
    out.shared.count = state.count;
    out.shared.best = state.best;
    out.shared.dark = state.dark + 1;
    out.shared.cat = state.cat < 0 ? 0 : state.gone[state.cat] ? 2 : 1;
    out.shared.paw = state.paw;
    // Ticks since the last clash; 30 and more is none.
    out.shared.clash = Math.min(30, state.tick - state.clashAt);
    out.shared.last = state.who + 1;
    for (let j = 0; j < state.cast; j++) out.player[j].gone = state.gone[j] ? 1 : 0;
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => Math.min(1, state.best / spec.target),

  done: (state) => state.finished,

  perfect: (spec, tick, j) => ({ act: spec.plan.some((press) => press.who === j && press.tick === tick) ? 1 : 0 }),
};
