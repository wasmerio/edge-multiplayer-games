// Roast Chestnuts: tap a pan to drop a chestnut in, tap it again inside its marked arc to serve it.
// By level; level 0 is the trial: one slow pan, one chestnut, a wide arc.
const ROAST = [[60], [55, 75], [45, 65, 90], [34, 48, 64]];
const JITTER = [8, 8, 6, 4];
const ARC = [40, 30, 24, 16];
const BUDGET = [200, 810, 810, 810];
const MOST = [1, 99, 99, 99];
const LEAD = 15;
const GAP = 8;
const EDGE = 6;
const GRACE = 5;
const TRIAL_END = 240;
const EMPTY = 0;
const ROASTING = 1;
const BURNT = 2;

// The flawless player's taps: every pan kept busy, no two taps closer than GAP, each serve near the middle of its arc.
function plan(pans, budget, most) {
  const taps = [];
  const free = (tick) => taps.every((tap) => Math.abs(tap.tick - tick) >= GAP);
  const ready = pans.map((_, i) => LEAD + i * GAP);
  while (taps.length < most * 2) {
    const i = ready.indexOf(Math.min(...ready));
    const reach = pans[i].open / 2 - EDGE;
    let drop = ready[i];
    let serve = -1;
    for (; serve < 0; drop++) {
      if (!free(drop)) continue;
      const middle = drop + pans[i].roast + pans[i].open / 2;
      for (let d = 0; d <= reach && serve < 0; d++) serve = free(middle + d) ? middle + d : free(middle - d) ? middle - d : -1;
      if (serve >= 0) break;
    }
    if (serve > budget) break;
    taps.push({ tick: drop, pan: i }, { tick: serve, pan: i });
    ready[i] = serve + GAP;
  }
  return taps.sort((a, b) => a.tick - b.tick);
}

// A pan's tap counter, two bits each, as the device sends them in one signal.
const counterOf = (sent, i) => (sent >> (i * 2)) & 3;

export default {
  id: "roast-chestnuts",
  category: "fingers",
  verb: "Roast and serve",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["taps"],
  player: ["pan1", "pan2", "pan3", "served", "spoiled"],
  shared: [],

  setup(rng, { level }) {
    const pans = rng.shuffle(ROAST[level]).map((roast) => ({ roast: roast + rng.int(-JITTER[level], JITTER[level]), open: ARC[level] }));
    const taps = plan(pans, BUDGET[level], MOST[level]);
    return { level, pans, taps, order: taps.length / 2, limit: level === 0 ? TRIAL_END : 0 };
  },

  start(spec, cast) {
    return {
      members: Array.from({ length: cast }, () => ({ pans: spec.pans.map(() => ({ on: EMPTY, since: 0 })), seen: spec.pans.map(() => 0), served: 0, spoiled: 0 })),
      tick: 0, good: [], bad: [], over: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.members.forEach((member, j) => {
      const sent = input[j]?.taps ?? 0;
      spec.pans.forEach((pan, i) => {
        const slot = member.pans[i];
        if (slot.on === ROASTING && tick - slot.since > pan.roast + pan.open) { slot.on = BURNT; member.spoiled += 1; state.bad.push(j); }
      });
      // The round button serves the first ripe pan; with one pan it does everything.
      let button = -1;
      if (input[j]?.tap) {
        button = spec.pans.findIndex((pan, i) => member.pans[i].on === ROASTING && tick - member.pans[i].since >= pan.roast);
        if (button < 0 && spec.pans.length === 1) button = 0;
      }
      spec.pans.forEach((pan, i) => {
        const slot = member.pans[i];
        const count = counterOf(sent, i);
        const presses = ((count - member.seen[i]) & 3) + (i === button ? 1 : 0);
        member.seen[i] = count;
        for (let n = 0; n < presses; n++) {
          const age = tick - slot.since;
          if (slot.on === EMPTY) { slot.on = ROASTING; slot.since = tick; }
          else if (slot.on === BURNT) slot.on = EMPTY;
          else if (age < GRACE) continue;
          else if (age >= pan.roast) { slot.on = EMPTY; member.served += 1; state.good.push(j); }
          else { slot.on = EMPTY; member.spoiled += 1; state.bad.push(j); }
        }
      });
    });
    if (spec.limit && tick + 1 >= spec.limit) state.over = true;
  },

  publish(state, out) {
    state.members.forEach((member, j) => {
      member.pans.forEach((slot, i) => {
        // 0 empty, 255 burnt, else the ticks it has roasted plus one.
        out.player[j][`pan${i + 1}`] = slot.on === EMPTY ? 0 : slot.on === BURNT ? 255 : Math.min(250, state.tick - slot.since + 1);
      });
      out.player[j].served = Math.min(255, member.served);
      out.player[j].spoiled = Math.min(255, member.spoiled);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.served / spec.order));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state, spec) => state.over || state.members.every((member) => member.served >= spec.order),

  perfect(spec, tick) {
    const counts = spec.pans.map(() => 0);
    for (const tap of spec.taps) if (tap.tick <= tick) counts[tap.pan] += 1;
    return { act: 0, taps: counts.reduce((bits, count, i) => bits | ((count & 3) << (i * 2)), 0) };
  },
};
