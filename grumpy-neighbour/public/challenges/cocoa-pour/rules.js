// Cocoa Pour: hold the button to fill each mug and let go at the line; over the rim is a mess.
export const FULL = 1000;
const LEAD = 12;
const SEGMENT = 8;
const TAIL = 15;
const REACH = 300;
// By level; level 0 is the practice: one slow mug with a wide line. Fills are thousandths of a mug.
const MUGS = [1, 3, 4, 5];
const SLACK = [30, 30, 28, 24];
const BAND = [80, 60, 45, 35];
const RATES = [[9, 11], [13, 18], [18, 25], [22, 28]];
const SLOW = [12, 16];
const LINES = [[650, 750], [550, 820], [550, 820], [550, 780]];

const rateAt = (mug, held) => mug.rates[Math.floor(held / SEGMENT) % mug.rates.length];

function judge(state, spec, mug, member, j) {
  const over = member.fill >= FULL;
  const miss = Math.max(0, Math.abs(member.fill - mug.line) - spec.band) / REACH;
  member.last = over ? 0 : Math.max(0, 1 - miss * miss);
  member.phase = over ? 3 : 2;
  member.sum += member.last;
  if (member.last >= 0.9) { member.spot += 1; state.good.push(j); }
  else if (member.last < 0.5) state.bad.push(j);
}

export default {
  id: "cocoa-pour",
  category: "fingers",
  verb: "Pour to the line",
  cast: 1,
  scales: true,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: [],
  player: ["fill", "phase", "last", "spot"],
  shared: ["mug", "cursor"],

  setup(rng, { level }) {
    const mugs = [];
    let start = 0;
    for (let i = 0; i < MUGS[level]; i++) {
      const fast = () => rng.int(RATES[level][0], RATES[level][1]);
      const rates = level < 3 ? [fast()] : rng.shuffle([fast(), fast(), rng.int(SLOW[0], SLOW[1])]);
      const mug = { start, rates, line: rng.int(LINES[level][0], LINES[level][1]), hold: 0, slot: 0 };
      // The longest pour that stays under the line.
      for (let fill = 0; fill + rateAt(mug, mug.hold) < mug.line; mug.hold += 1) fill += rateAt(mug, mug.hold);
      mug.slot = LEAD + mug.hold + SLACK[level];
      start += mug.slot;
      mugs.push(mug);
    }
    return { level, band: BAND[level], lead: LEAD, mugs, total: start };
  },

  start(spec, cast) {
    return {
      index: 0, cursor: 0, rest: 0, finished: false, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ mug: -1, fill: 0, held: 0, phase: 0, last: 0, sum: 0, spot: 0, was: false })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const index = spec.mugs.findIndex((mug) => tick < mug.start + mug.slot);
    if (index < 0) { state.index = spec.mugs.length; state.finished = true; return; }
    const mug = spec.mugs[index];
    state.index = index;
    state.cursor = tick - mug.start;
    state.beat = state.cursor === 0;
    const closing = state.cursor === mug.slot - 1;
    state.members.forEach((member, j) => {
      if (member.mug !== index) Object.assign(member, { mug: index, fill: 0, held: 0, phase: 0, last: 0 });
      const act = Boolean(input[j]?.act);
      if (member.phase === 0 && act && !member.was) member.phase = 1;
      if (member.phase === 1 && act) {
        member.fill = Math.min(FULL, member.fill + rateAt(mug, member.held));
        member.held += 1;
      }
      if (member.phase < 2 && (closing || member.fill >= FULL || (member.phase === 1 && !act))) judge(state, spec, mug, member, j);
      member.was = act;
    });
    if (index === spec.mugs.length - 1 && state.members.every((member) => member.phase >= 2)) {
      state.rest += 1;
      if (state.rest >= TAIL) state.finished = true;
    }
  },

  publish(state, out) {
    out.shared.mug = state.index;
    out.shared.cursor = state.cursor;
    state.members.forEach((member, j) => {
      out.player[j].fill = Math.round(member.fill / 4);
      out.player[j].phase = member.phase;
      out.player[j].last = Math.round(member.last * 100);
      out.player[j].spot = member.spot;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, member.sum / spec.mugs.length)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    return { act: spec.mugs.some((mug) => tick >= mug.start + LEAD && tick < mug.start + LEAD + mug.hold) ? 1 : 0 };
  },
};
