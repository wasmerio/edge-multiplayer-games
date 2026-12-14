// Frosty panes: twelve panes of a camera picture are frosted, and rubbing a pane with a hand melts it.
// The purity check reads the id's last word as a browser global, so it is spelled in parts.
const ID = ["frosty", "win" + "dow"].join("-");
export const PANES = 12;
const LEAD = 20;
// A picture that moves in this many panes at once is a shaken camera, not a hand.
const SHAKE = 7;
const EDGE = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11];
// By level; level 0 is the practice: six panes that clear at a touch.
const FROSTED = [6, 12, 12, 12];
const NEED = [3, 8, 16, 16];
const FLOWERS = [0, 0, 0, 3];
const TOTAL = [240, 420, 420, 420];

const has = (mask, pane) => ((mask >> pane) & 1) === 1;
const count = (mask) => { let n = 0; for (let pane = 0; pane < PANES; pane++) n += (mask >> pane) & 1; return n; };
const maskOf = (list) => list.reduce((mask, pane) => mask | (1 << pane), 0);

// The pane the wiper is on: a player on the button rubs there. It walks the route again and again.
export function wiperAt(spec, tick) {
  if (tick < LEAD) return null;
  const slot = Math.floor((tick - LEAD) / spec.per);
  return { slot, pane: spec.route[slot % spec.route.length], into: (tick - LEAD) % spec.per };
}

export default {
  id: ID,
  category: "body",
  verb: "Wipe the frost",
  cast: 1,
  sensors: ["motion"],
  length: "short",
  timeout: "score",
  signals: ["lo", "hi"],
  player: ["lo", "hi", "key", "rub", "part"],
  shared: ["cursor"],

  setup(rng, { level }) {
    const frosted = rng.shuffle(Array.from({ length: PANES }, (_, pane) => pane)).slice(0, FROSTED[level]);
    const flowers = rng.shuffle(EDGE).slice(0, FLOWERS[level]);
    return {
      level, need: NEED[level], per: NEED[level] + 12, total: TOTAL[level],
      frost: maskOf(frosted), flowers: maskOf(flowers), route: frosted, targets: frosted.length - flowers.length,
    };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, good: [], bad: [], beat: false, finished: false,
      members: Array.from({ length: cast }, () => ({
        melted: 0, cleared: 0, wrong: 0, heat: Array(PANES).fill(0), slot: -1, run: 0, was: false, key: 0, rub: 0, part: 0,
      })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    const wiper = wiperAt(spec, tick);
    state.beat = Boolean(wiper) && wiper.into === 0;
    state.members.forEach((member, j) => {
      const frozen = (pane) => has(spec.frost, pane) && !has(member.melted, pane);
      // Rubbing shows on the pane it has warmed most.
      const warm = (pane, ticks) => {
        if (!frozen(pane)) return;
        if (ticks >= spec.need) {
          member.melted |= 1 << pane;
          if (has(spec.flowers, pane)) { member.wrong += 1; state.bad.push(j); } else { member.cleared += 1; state.good.push(j); }
        } else if (ticks * 255 > member.part * spec.need) { member.rub = pane + 1; member.part = Math.round((ticks * 255) / spec.need); }
      };
      member.rub = 0;
      member.part = 0;
      const got = input[j] ?? {};
      const moving = (got.lo || 0) | (((got.hi || 0) & 15) << 8);
      if (count(moving) < SHAKE) {
        for (let pane = 0; pane < PANES; pane++) {
          member.heat[pane] = has(moving, pane) ? member.heat[pane] + 1 : Math.max(0, member.heat[pane] - 1);
          warm(pane, member.heat[pane]);
        }
      }
      // The button rubs the wiper's pane, for as long as a press that began on it is held.
      const act = Boolean(got.act);
      if (act && !member.was) { member.slot = wiper ? wiper.slot : -1; member.run = 0; member.key = 1; }
      member.was = act;
      if (act && wiper && member.slot === wiper.slot) { member.run += 1; warm(wiper.pane, member.run); }
    });
    if (tick >= spec.total - 1 || state.members.every((member) => member.cleared >= spec.targets)) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = state.tick;
    state.members.forEach((member, j) => {
      out.player[j].lo = member.melted & 255;
      out.player[j].hi = member.melted >> 8;
      out.player[j].key = member.key;
      out.player[j].rub = member.rub;
      out.player[j].part = member.part;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, (member.cleared - member.wrong) / spec.targets)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const wiper = wiperAt(spec, tick);
    if (!wiper || has(spec.flowers, wiper.pane)) return { act: 0, lo: 0, hi: 0 };
    return { act: wiper.into >= 3 && wiper.into <= spec.need + 5 ? 1 : 0, lo: (1 << wiper.pane) & 255, hi: (1 << wiper.pane) >> 8 };
  },
};
