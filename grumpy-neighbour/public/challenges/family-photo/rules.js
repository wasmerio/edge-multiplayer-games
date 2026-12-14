// Family Photo: the models dance then freeze together; the photographer snaps once while all are still.
const STILL = 60;
const DANCE_AT = 128;
const STILL_RUN = 5;
const REACH = 90;
const TIMER = 24;
const HELD = 8; // solo without a camera: holding the button this long counts as dancing
// By level; level 0 is the trial: one photo, a long freeze.
const PHOTOS = [1, 4, 6, 8];
const DANCE = [45, 40, 36, 32];
const FREEZE = [64, 52, 46, 42];

// Which cycle a tick falls in, and how far along.
export function locate(spec, tick) {
  let start = 0;
  for (let index = 0; index < spec.cycles.length; index++) {
    const { dance, freeze } = spec.cycles[index];
    if (tick < start + dance + freeze) return { index, cursor: tick - start, mode: tick - start < dance ? 0 : 1, span: dance + freeze, start };
    start += dance + freeze;
  }
  return { index: spec.cycles.length, cursor: 0, mode: 0, span: 0, start };
}

const holderOf = (spec, tick, cast) => (cast > 1 ? spec.cycles[Math.min(locate(spec, tick).index, spec.cycles.length - 1)].holder % cast : -1);

export default {
  id: "family-photo",
  category: "body",
  verb: "Freeze and snap",
  cast: 3,
  sensors: ["motion"],
  length: "medium",
  timeout: "score",
  signals: ["motion"],
  player: ["still", "energy", "holder"],
  shared: ["cycle", "mode", "cursor", "span", "good", "blurred", "ready", "target"],

  setup(rng, { level, cast }) {
    const cycles = [];
    let last = -1;
    for (let i = 0; i < PHOTOS[level] + 1; i++) {
      let holder = 0;
      if (level === 3 && cast > 1) do holder = rng.int(0, cast - 1); while (holder === last);
      last = holder;
      cycles.push({ dance: DANCE[level] + rng.int(-4, 4), freeze: FREEZE[level] + rng.int(-4, 4), holder });
    }
    return { level, cast, target: PHOTOS[level], cycles, total: cycles.reduce((sum, cycle) => sum + cycle.dance + cycle.freeze, 0) };
  },

  start(spec, cast) {
    return {
      cast, target: spec.target, holder: -1, at: locate(spec, 0), good: 0, blurred: 0, lastPhoto: -1, pending: -1, ready: false,
      events: { good: [], bad: [] }, beat: false, finished: false,
      members: Array.from({ length: cast }, () => ({ run: 0, lastDance: -1, energy: 0, held: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.events = { good: [], bad: [] };
    state.beat = false;
    const at = locate(spec, tick);
    if (at.index >= spec.cycles.length) { state.finished = true; return; }
    if (at.mode === 0 && at.cursor === 0) state.beat = true;
    state.at = at;
    const holder = holderOf(spec, tick, state.cast);
    state.holder = holder;
    state.members.forEach((member, j) => {
      member.held = input[j]?.act ? member.held + 1 : 0;
      const stand = state.cast > 1 ? j !== holder && member.held > 0 : member.held >= HELD;
      const energy = Math.max(input[j]?.motion ?? 0, stand ? 255 : 0);
      member.energy = energy;
      member.run = energy < STILL ? member.run + 1 : 0;
      if (energy > DANCE_AT) member.lastDance = tick;
    });
    const models = state.members.filter((_, j) => j !== holder);
    state.ready = models.every((member) => member.run >= STILL_RUN && member.lastDance > state.lastPhoto && tick - member.lastDance <= REACH);
    let snap = false;
    if (state.cast > 1) snap = Boolean(input[holder]?.tap);
    else if (state.pending < 0 && input[0]?.tap) state.pending = tick + TIMER;
    else if (tick === state.pending) { snap = true; state.pending = -1; }
    if (!snap) return;
    if (state.ready) { state.good += 1; state.lastPhoto = tick; state.events.good.push(Math.max(holder, 0)); } else { state.blurred += 1; state.events.bad.push(Math.max(holder, 0)); }
  },

  publish(state, out) {
    const at = state.at;
    out.shared.cycle = at.index;
    out.shared.mode = at.mode;
    out.shared.cursor = at.cursor;
    out.shared.span = at.span;
    out.shared.good = state.good;
    out.shared.blurred = Math.min(255, state.blurred);
    out.shared.ready = state.ready ? 1 : 0;
    out.shared.target = state.target;
    state.members.forEach((member, j) => {
      out.player[j].still = member.run >= STILL_RUN ? 1 : 0;
      out.player[j].energy = member.energy;
      out.player[j].holder = j === state.holder ? 1 : 0;
    });
    for (const j of state.events.good) out.good(j);
    for (const j of state.events.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => Math.max(0, Math.min(1, (state.good - state.blurred * 0.5) / spec.target)),

  done: (state, spec) => state.finished || state.good >= spec.target,

  perfect(spec, tick, j) {
    const at = locate(spec, tick);
    if (at.index >= spec.cycles.length) return { act: 0, motion: 0 };
    const { dance, holder } = spec.cycles[at.index];
    const solo = spec.cast === 1;
    const holds = !solo && j === holder % spec.cast;
    if (at.mode === 0) return { act: 0, motion: holds ? 0 : 230 };
    const press = solo ? at.cursor === dance + 2 : holds && at.cursor === dance + (spec.cycles[at.index].freeze >> 1);
    return { act: press ? 1 : 0, motion: 0 };
  },
};
