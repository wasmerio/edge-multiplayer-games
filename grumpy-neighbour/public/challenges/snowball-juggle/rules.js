// Snowball Juggle: snowballs fall in the camera picture, a wave in the ball's column bats each one back up.
const COLUMNS = 4;
const LEAD = 20;
const TAIL = 20;
const LIT = 100;
const NEED = 4;
// By level: balls, ticks between tosses, fall time, hitting band depth, gust size, drop penalty.
const TABLE = [
  { balls: 2, gap: 90, fall: 60, band: 30, gust: 0, penalty: 1 },
  { balls: 5, gap: 78, fall: 48, band: 18, gust: 0, penalty: 1 },
  { balls: 5, gap: 72, fall: 44, band: 14, gust: 1.2, penalty: 1 },
  { balls: 9, gap: 36, fall: 48, band: 12, gust: 1.2, penalty: 1 },
];
const SIGNALS = ["z0", "z1", "z2", "z3"];

const bandOf = (spec, ball) => [ball.start + spec.fall - spec.band, ball.start + spec.fall];

export default {
  id: "snowball-juggle",
  category: "body",
  verb: "Bat the snowball",
  cast: 1,
  sensors: ["motion"],
  length: "short",
  timeout: "score",
  signals: SIGNALS,
  player: ["hits", "drops"],
  shared: ["cursor", "got", "lost"],

  setup(rng, { level }) {
    const row = TABLE[level];
    let last = -1;
    const balls = [];
    for (let i = 0; i < row.balls; i++) {
      let col = rng.int(0, COLUMNS - 1);
      if (col === last) col = (col + rng.int(1, COLUMNS - 1)) % COLUMNS;
      last = col;
      const side = rng.pick([-1, 1]);
      balls.push({ start: LEAD + i * row.gap, col, drift: row.gust ? side * (0.6 + rng.next() * (row.gust - 0.6)) : 0 });
    }
    return { level, ...row, balls, total: LEAD + (row.balls - 1) * row.gap + row.fall + TAIL };
  },

  start(spec, cast) {
    return {
      members: Array.from({ length: cast }, () => ({ hits: 0, drops: 0, run: spec.balls.map(() => 0), got: 0, lost: 0 })),
      good: [], bad: [], beat: false, tick: 0, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    state.members.forEach((member, j) => {
      const zones = SIGNALS.map((name) => input[j]?.[name] || 0);
      const lit = zones.map((value) => value >= LIT);
      const whole = lit.filter(Boolean).length > COLUMNS / 2;
      spec.balls.forEach((ball, i) => {
        const [from, to] = bandOf(spec, ball);
        if (tick === to) {
          if (!(member.got & (1 << i))) { member.drops += 1; member.lost |= 1 << i; state.bad.push(j); }
          return;
        }
        if (tick < from || tick > to || member.got & (1 << i)) return;
        member.run[i] = !whole && lit[ball.col] ? member.run[i] + 1 : 0;
        if (member.run[i] >= NEED) { member.hits += 1; member.got |= 1 << i; state.good.push(j); }
      });
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].hits = member.hits;
      out.player[j].drops = Math.min(255, member.drops);
    });
    out.shared.got = state.members[0]?.got ?? 0;
    out.shared.lost = state.members[0]?.lost ?? 0;
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, (member.hits - member.drops * spec.penalty) / spec.balls.length)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const out = { act: 0 };
    SIGNALS.forEach((name) => { out[name] = 0; });
    for (const ball of spec.balls) {
      const [from, to] = bandOf(spec, ball);
      if (tick >= from - 1 && tick <= to) { out.act = 1; out[SIGNALS[ball.col]] = 255; }
    }
    return out;
  },
};
