// Catch the Cat: the cat pops up in one of six panes; tap her pane before she ducks, and leave the dog alone.
export const PANES = 6;
export const CAT = 0;
export const DOG = 1;
const LEAD = 20;
const GRACE = 6;
const EMPTY = 15;
const REACT = 8;
// By level; level 0 is the practice: the cat shows twice, two seconds each time.
const SLOTS = [2, 6, 8, 8];
const SHOW = [60, 40, 30, 24];
const GAPS = [[20, 28], [12, 24], [8, 16], [10, 16]];

const others = (taken) => Array.from({ length: PANES }, (_, i) => i + 1).filter((pane) => !taken.includes(pane));

export default {
  id: "catch-the-cat",
  category: "fingers",
  verb: "Tap the cat",
  cast: 1,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: ["pane", "taps"],
  player: ["hits", "cost", "last", "lo", "hi"],
  shared: ["tick"],

  setup(rng, { level }) {
    const len = SHOW[level];
    const dogs = level === 2 ? [rng.int(1, 3), rng.int(4, 6)] : [];
    const shows = [];
    let at = LEAD;
    let taken = [];
    for (let slot = 0; slot < SLOTS[level]; slot++) {
      const pane = rng.pick(others(taken));
      const kind = dogs.includes(slot) ? DOG : CAT;
      const here = [{ at, len, pane, kind, tap: kind === CAT ? at + REACT : -1 }];
      // Level 3 shows two animals at once: the cat with a dog, or now and then with a second cat.
      if (level === 3) {
        const second = rng.pick([DOG, DOG, CAT]);
        here.push({ at, len, pane: rng.pick(others([...taken, pane])), kind: second, tap: second === CAT ? at + REACT * 2 : -1 });
      }
      shows.push(...here);
      taken = here.map((show) => show.pane);
      at += len + rng.int(GAPS[level][0], GAPS[level][1]);
    }
    return { level, shows, cats: shows.filter((show) => show.kind === CAT).length, total: at + GRACE };
  },

  start(spec, cast) {
    return {
      tick: 0,
      members: Array.from({ length: cast }, () => ({ hits: 0, cost: 0, seen: 0, last: 0, got: spec.shows.map(() => false) })),
      good: [], bad: [], finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.finished = tick >= spec.total;
    state.members.forEach((member, j) => {
      const taps = input[j]?.taps || 0;
      const pane = input[j]?.pane || 0;
      if (taps === member.seen) return;
      member.seen = taps;
      if (pane < 1 || pane > PANES) return;
      member.last = pane;
      let hit = -1;
      let near = false;
      spec.shows.forEach((show, i) => {
        if (show.pane !== pane || tick < show.at) return;
        if (tick <= show.at + show.len + GRACE) hit = i;
        else if (tick <= show.at + show.len + EMPTY) near = true;
      });
      if (hit < 0) {
        if (!near) { member.cost += 1; state.bad.push(j); }
        return;
      }
      if (member.got[hit]) return;
      member.got[hit] = true;
      if (spec.shows[hit].kind === CAT) { member.hits += 1; state.good.push(j); } else { member.cost += 1; state.bad.push(j); }
    });
  },

  publish(state, out) {
    out.shared.tick = Math.min(65535, state.tick);
    state.members.forEach((member, j) => {
      // Which shows this member has tapped, one bit each over two values.
      const bits = member.got.reduce((sum, got, i) => sum | (got ? 1 << i : 0), 0);
      out.player[j].hits = member.hits;
      out.player[j].cost = Math.min(255, member.cost);
      out.player[j].last = member.last;
      out.player[j].lo = bits & 255;
      out.player[j].hi = (bits >> 8) & 255;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, (member.hits - member.cost) / spec.cats)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    let taps = 0;
    let pane = 0;
    for (const show of spec.shows) if (show.tap >= 0 && show.tap <= tick) { taps += 1; pane = show.pane; }
    return { act: 0, pane, taps };
  },
};
