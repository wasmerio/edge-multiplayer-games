// Gift Workshop: tap to cut, hold to wrap, tap twice to tie; a gift that finds its shelf full falls off.
export const CUT = 0;
export const WRAP = 1;
export const TIE = 2;
export const TAP = 10;
const SETTLE = 12;
// By level; level 0 is the practice: one gift through all three stations.
const ORDER = [1, 4, 5, 6];
const WRAPS = [[24], [20, 30], [20, 30, 40], [30, 40]];
const KNOTS = [[2], [2], [2, 3], [2, 3]];
const SHELF = [2, 2, 2, 1];
const TOTAL = [240, 600, 780, 900];

// Who works a station: one caroller does all three, two split them, three or more take one each.
export const owns = (cast, j, station) => cast <= 1 || (cast === 2 ? (station === WRAP) === (j === 1) : j % 3 === station);

export default {
  id: "gift-workshop",
  category: "fingers",
  verb: "Cut, wrap, tie",
  cast: 3,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: [],
  player: ["held", "taps"],
  shared: ["next", "a0", "a1", "b0", "b1", "made", "lost", "left"],

  setup(rng, { level, cast }) {
    const gifts = [];
    let at = 12;
    for (let i = 0; i < ORDER[level]; i++) {
      const wrap = rng.pick(WRAPS[level]);
      const knot = rng.pick(KNOTS[level]);
      const from = at + 20;
      const to = from + wrap + 2;
      const ties = Array.from({ length: knot }, (_, k) => to + 10 + k * 8);
      gifts.push({ wrap, knot, hue: rng.int(0, 7), cut: at, from, to, ties });
      at = ties[knot - 1] + 20;
    }
    return { level, cast: Math.max(1, cast || 1), shelf: SHELF[level], total: TOTAL[level], gifts };
  },

  start(spec, cast) {
    return {
      next: 0, a: [], b: [], made: 0, lost: 0, left: spec.total, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ held: 0, taps: 0, idle: 0, wrapped: false })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.left = Math.max(0, spec.total - tick - 1);
    const cast = state.members.length;
    const mark = (j, ok) => (ok ? state.good : state.bad).push(j);
    const cut = (j) => {
      if (!owns(cast, j, CUT) || state.next >= spec.gifts.length) return mark(j, false);
      const gift = state.next++;
      if (state.a.length >= spec.shelf) { state.lost += 1; return mark(j, false); }
      state.a.push(gift);
      mark(j, true);
    };
    const wrap = (j) => {
      if (!owns(cast, j, WRAP) || !state.a.length) return mark(j, false);
      const gift = state.a.shift();
      if (state.b.length >= spec.shelf) { state.lost += 1; return mark(j, false); }
      state.b.push(gift);
      mark(j, true);
    };
    const tie = (j, taps) => {
      if (!owns(cast, j, TIE) || !state.b.length || spec.gifts[state.b[0]].knot !== taps) return mark(j, false);
      state.b.shift();
      state.made += 1;
      mark(j, true);
    };
    state.members.forEach((member, j) => {
      if (input[j]?.act) {
        member.held += 1;
        member.idle = 0;
        const need = spec.gifts[state.a[0]]?.wrap ?? spec.gifts[0].wrap;
        if (!member.wrapped && member.held >= need && state.a.length) { member.wrapped = true; wrap(j); }
        return;
      }
      if (member.held > 0) {
        if (member.held <= TAP) member.taps += 1;
        else if (!member.wrapped) mark(j, false);
        member.held = 0;
        member.wrapped = false;
        member.idle = 0;
        return;
      }
      if (member.taps > 0 && ++member.idle >= SETTLE) {
        if (member.taps === 1) cut(j); else tie(j, member.taps);
        member.taps = 0;
      }
    });
  },

  publish(state, out) {
    out.shared.next = state.next;
    out.shared.a0 = (state.a[0] ?? -1) + 1;
    out.shared.a1 = (state.a[1] ?? -1) + 1;
    out.shared.b0 = (state.b[0] ?? -1) + 1;
    out.shared.b1 = (state.b[1] ?? -1) + 1;
    out.shared.made = state.made;
    out.shared.lost = state.lost;
    out.shared.left = state.left;
    state.members.forEach((member, j) => {
      out.player[j].held = Math.min(255, member.held);
      out.player[j].taps = Math.min(255, member.taps);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score: (state, spec) => Math.max(0, Math.min(1, (state.made - state.lost) / spec.gifts.length)),

  done: (state, spec) => state.made + state.lost >= spec.gifts.length || state.left <= 0,

  perfect(spec, tick, j) {
    if (j > 2) return { act: 0 };
    for (const gift of spec.gifts) {
      if (owns(spec.cast, j, CUT) && tick === gift.cut) return { act: 1 };
      if (owns(spec.cast, j, WRAP) && tick >= gift.from && tick <= gift.to) return { act: 1 };
      if (owns(spec.cast, j, TIE) && gift.ties.includes(tick)) return { act: 1 };
    }
    return { act: 0 };
  },
};
