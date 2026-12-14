// Long Skis: stride marks cross the lane, left or right; the party pushes on the marked side and the skis slide on a majority.
const BEFORE = 2;
const AFTER = 12;
const START = 30;
const TAIL = 20;
const PUSH_AT = 50;
// By level: strides, and the range of ticks between two marks. Level 0 is the trial, four slow strides.
const STRIDES = [4, 6, 7, 8];
const GAPS = [[38, 42], [26, 32], [20, 36], [20, 30]];

const open = (mark, tick) => tick >= mark.t - BEFORE && tick <= mark.t + AFTER;

// The side a player pushes this tick: 1 left, 2 right, 0 none. The button pushes the marked side.
function side(entry, spec, tick) {
  if (entry?.tap) {
    const mark = spec.marks.find((each) => open(each, tick));
    if (mark) return mark.side;
  }
  const left = entry?.left ?? 0;
  const right = entry?.right ?? 0;
  if (left >= PUSH_AT && left > right * 1.5 + 20) return 1;
  if (right >= PUSH_AT && right > left * 1.5 + 20) return 2;
  return 0;
}

export default {
  id: "long-skis",
  category: "body",
  verb: "Push together",
  cast: "all",
  scales: true,
  sensors: ["motion"],
  length: "short",
  timeout: "score",
  signals: ["left", "right"],
  player: ["side", "credit", "extra"],
  shared: ["tick", "slid", "gone"],

  setup(rng, { level }) {
    const marks = [];
    let t = START + rng.int(0, 8);
    let first = rng.int(1, 2);
    for (let i = 0; i < STRIDES[level]; i++) {
      let mark = i === 0 ? first : 3 - marks[i - 1].side;
      if (level === 3 && i > 0 && rng.int(0, 2) === 0) mark = marks[i - 1].side;
      marks.push({ t, side: mark });
      t += rng.int(GAPS[level][0], GAPS[level][1]);
    }
    return { level, marks, total: marks[marks.length - 1].t + AFTER + TAIL };
  },

  start(spec, cast) {
    return {
      cast, tick: 0, slid: 0, gone: 0, finished: false,
      credit: Array.from({ length: cast }, () => spec.marks.map(() => false)),
      members: Array.from({ length: cast }, () => ({ side: 0, extra: 0, was: false })),
      good: [], bad: [], beat: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    const live = spec.marks.findIndex((mark) => open(mark, tick));
    state.members.forEach((member, j) => {
      const entry = input[j];
      member.side = side(entry, spec, tick);
      if (entry?.tap && (live < 0 || state.credit[j][live])) { member.extra += 1; state.bad.push(j); }
      spec.marks.forEach((mark, i) => {
        if (!open(mark, tick) || state.credit[j][i] || member.side !== mark.side) return;
        state.credit[j][i] = true;
        state.good.push(j);
      });
    });
    spec.marks.forEach((mark, i) => {
      if (tick === mark.t) state.beat = true;
      if (tick !== mark.t + AFTER + 1) return;
      state.gone += 1;
      const pushed = state.credit.filter((row) => row[i]).length;
      if (pushed * 2 > state.cast) state.slid |= 1 << i;
    });
    if (tick >= spec.total) state.finished = true;
  },

  publish(state, out) {
    out.shared.tick = state.tick;
    out.shared.slid = state.slid;
    out.shared.gone = state.gone;
    state.members.forEach((member, j) => {
      out.player[j].side = member.side;
      out.player[j].credit = state.credit[j].reduce((bits, got, i) => bits | (got ? 1 << i : 0), 0);
      out.player[j].extra = Math.min(255, member.extra);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    let slid = 0;
    for (let i = 0; i < spec.marks.length; i++) if (state.slid & (1 << i)) slid += 1;
    const extra = state.members.reduce((sum, member) => sum + member.extra, 0) / Math.max(1, state.cast);
    return Math.max(0, Math.min(1, (slid - extra * 0.5) / spec.marks.length));
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const mark = spec.marks.find((each) => tick >= each.t + 3 && tick <= each.t + 5);
    if (!mark) return { act: 0, left: 0, right: 0 };
    return { act: 1, left: mark.side === 1 ? 200 : 0, right: mark.side === 2 ? 200 : 0 };
  },
};
