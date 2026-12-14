// Coat Check: guests hand in hats one by one, then return in another order; tap each guest's hat on the rack.
const LEAD = 15;
const PAUSE = 15;
const GRACE = 8;
const TAIL = 2;
export const SHAPES = 4;
export const PATTERNS = 4;
export const COLOURS = 5;
export const NAMES = ["Ada", "Bo", "Cy", "Di", "Ed", "Flo"];
// By level; level 0 is the trial: two very different hats, shown slowly.
const GUESTS = [2, 3, 5, 6];
const SHOW = [40, 40, 30, 30];
const ASK = [50, 60, 55, 50];
const APART = [3, 2, 2, 2];

const apart = (a, b) => a.reduce((sum, value, i) => sum + (value === b[i] ? 0 : 1), 0);
const hatOf = (rng) => [rng.int(0, SHAPES - 1), rng.int(0, PATTERNS - 1), rng.int(0, COLOURS - 1)];
const fresh = (rng, hats, min) => {
  for (let tries = 0; tries < 200; tries++) {
    const hat = hatOf(rng);
    if (hats.every((other) => apart(hat, other) >= min)) return hat;
  }
  return hatOf(rng);
};
const askStart = (spec) => LEAD + spec.guests.length * spec.show + PAUSE;

// Where a tick falls: 0 lead, 1 guests arrive (index = guest), 2 pause, 3 guests return (index = slot), 4 over.
export function locate(spec, tick) {
  const n = spec.guests.length;
  if (tick < LEAD) return { phase: 0, idx: 0, left: LEAD - tick };
  if (tick < LEAD + n * spec.show) {
    const at = tick - LEAD;
    return { phase: 1, idx: Math.floor(at / spec.show), left: spec.show - (at % spec.show) };
  }
  if (tick < askStart(spec)) return { phase: 2, idx: 0, left: askStart(spec) - tick };
  const at = tick - askStart(spec);
  if (at < n * spec.ask) return { phase: 3, idx: Math.floor(at / spec.ask), left: spec.ask - (at % spec.ask) };
  return { phase: 4, idx: 0, left: 0 };
}

export default {
  id: "coat-check",
  category: "brain",
  verb: "Give back the hats",
  cast: "all",
  scales: true,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick"],
  player: ["right", "pick", "hit"],
  shared: ["phase", "idx", "left"],

  setup(rng, { level }) {
    const n = GUESTS[level];
    let hats = [];
    for (let i = 0; i < (level === 3 ? n - 1 : n); i++) hats.push(fresh(rng, hats, APART[level]));
    if (level === 3) {
      const twin = [...hats[0]];
      twin[1] = (twin[1] + rng.int(1, PATTERNS - 1)) % PATTERNS;
      hats.push(twin);
      hats = rng.shuffle(hats);
    }
    const names = rng.shuffle(NAMES).slice(0, n);
    const guests = hats.map((hat, i) => ({ hat, name: names[i], coat: i }));
    let order = rng.shuffle(guests.map((_, i) => i));
    for (let tries = 0; tries < 20 && order.every((g, i) => g === i); tries++) order = rng.shuffle(order);
    return { level, guests, order, rack: rng.shuffle(guests.map((_, i) => i)), show: SHOW[level], ask: ASK[level], total: askStart({ guests, show: SHOW[level] }) + n * ASK[level] + GRACE + TAIL };
  },

  start(spec, cast) {
    return {
      spec,
      at: locate(spec, 0),
      members: Array.from({ length: cast }, () => ({ right: 0, answers: spec.guests.map(() => 0) })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.at = locate(spec, tick);
    state.beat = state.at.phase === 1 &&tick >= LEAD && state.at.left === spec.show;
    const n = spec.guests.length;
    const rel = tick - askStart(spec);
    if (rel >= 0) {
      const slot = Math.floor(rel / spec.ask);
      const slots = rel % spec.ask < GRACE ? [slot, slot - 1] : [slot];
      state.members.forEach((member, j) => {
        const value = input[j]?.pick | 0;
        const hat = value & 15;
        if (hat < 1 || hat > n) return;
        const q = slots.find((s) => s >= 0 && s < n && s % 15 === value >> 4 && !member.answers[s]);
        if (q === undefined) return;
        member.answers[q] = hat;
        if (hat - 1 === spec.order[q]) { member.right += 1; state.good.push(j); } else state.bad.push(j);
      });
    }
    state.finished = tick >= spec.total - 1;
  },

  publish(state, out) {
    const { phase, idx, left } = state.at;
    out.shared.phase = phase;
    out.shared.idx = idx;
    out.shared.left = left;
    state.members.forEach((member, j) => {
      const answer = phase === 3 ? member.answers[idx] : 0;
      out.player[j].right = member.right;
      out.player[j].pick = answer;
      out.player[j].hit = answer && answer - 1 === state.spec.order[idx] ? 1 : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + member.right / spec.guests.length, 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const rel = tick - askStart(spec);
    const q = Math.floor(rel / spec.ask);
    if (rel < 0 || q >= spec.guests.length || rel % spec.ask < 2) return { act: 0 };
    return { act: 0, pick: ((q % 15) << 4) | (spec.order[q] + 1) };
  },
};
