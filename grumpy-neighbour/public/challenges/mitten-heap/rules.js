// Mitten Heap: find the one mitten on the sign among look-alikes in the heap, before the ring closes.
const GAP = 20;
const LOOK = 8;
const PATTERNS = 6;
const CUFFS = 5;
// By level; level 0 is the practice: two rounds, one striped mitten among plain ones.
const ROUNDS = [2, 4, 5, 6];
const SIZE = [6, 12, 16, 20];
const RING = [90, 100, 90, 75];

const same = (a, b) => (a.pattern === b.pattern) + (a.cuff === b.cuff) + (a.thumb === b.thumb);

function heapFor(rng, level) {
  const target = { pattern: rng.int(0, PATTERNS - 1), cuff: rng.int(0, CUFFS - 1), thumb: rng.int(0, 1), hue: rng.int(0, 5) };
  const others = [];
  if (level === 0) {
    target.pattern = 1;
    for (let i = 1; i < SIZE[0]; i++) others.push({ pattern: 0, cuff: rng.int(0, CUFFS - 1), thumb: rng.int(0, 1), hue: rng.int(0, 5) });
  } else {
    const all = [];
    for (let pattern = 0; pattern < PATTERNS; pattern++) for (let cuff = 0; cuff < CUFFS; cuff++) for (let thumb = 0; thumb < 2; thumb++) all.push({ pattern, cuff, thumb });
    const near = rng.shuffle(all.filter((m) => same(m, target) === 2));
    const some = rng.shuffle(all.filter((m) => same(m, target) === 1));
    const pool = level === 1 ? rng.shuffle([...near, ...some]) : [...near, ...some];
    for (const m of pool.slice(0, SIZE[level] - 1)) others.push({ ...m, hue: rng.int(0, 5) });
  }
  const heap = rng.shuffle([target, ...others]);
  return { target, heap, answer: heap.indexOf(target) };
}

export const tagOf = (round) => 1 + (round % LOOK) * 32;

export default {
  id: "mitten-heap",
  category: "brain",
  verb: "Find the mitten",
  cast: "all",
  scales: true,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick"],
  player: ["pick", "right", "wrong"],
  shared: ["round", "off", "ring", "rounds"],

  setup(rng, { level }) {
    const rounds = Array.from({ length: ROUNDS[level] }, () => heapFor(rng, level));
    return { level, ring: RING[level], span: RING[level] + GAP, rounds };
  },

  start(spec, cast) {
    return {
      spec, round: 0, off: 0, finished: false, good: [], bad: [], beat: false,
      members: Array.from({ length: cast }, () => ({ picked: -1, points: 0, right: 0, wrong: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const round = Math.floor(tick / spec.span);
    if (round >= spec.rounds.length) { state.finished = true; return; }
    const off = tick - round * spec.span;
    if (round !== state.round || off === 0) {
      state.round = round;
      state.members.forEach((member) => { member.picked = -1; });
    }
    state.round = round;
    state.off = off;
    if (off === 0) state.beat = true;
    if (off >= spec.ring) return;
    state.members.forEach((member, j) => {
      const value = input[j]?.pick || 0;
      if (member.picked >= 0 || value === 0) return;
      const place = value - tagOf(round);
      if (place < 0 || place >= 32) return;
      member.picked = place;
      if (place === spec.rounds[round].answer) { member.points += 1; member.right += 1; state.good.push(j); }
      else { member.points -= 0.5; member.wrong += 1; state.bad.push(j); }
    });
  },

  publish(state, out) {
    out.shared.round = state.round;
    out.shared.off = state.off;
    out.shared.ring = state.spec.ring;
    out.shared.rounds = state.spec.rounds.length;
    state.members.forEach((member, j) => {
      out.player[j].pick = member.picked + 1;
      out.player[j].right = member.right;
      out.player[j].wrong = Math.min(255, member.wrong);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.max(0, member.points / spec.rounds.length));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const round = Math.floor(tick / spec.span);
    const off = tick - round * spec.span;
    if (round >= spec.rounds.length || off < 8 || off >= spec.ring) return { act: 0, pick: 0 };
    return { act: 0, pick: tagOf(round) + spec.rounds[round].answer };
  },
};
