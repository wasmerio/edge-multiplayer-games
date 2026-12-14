// Cuckoo Clock: a clock shows an hour, the player sings one cuckoo (a high note, then a lower one) for each.
const LEAD = [30, 25, 22, 20];
const TAIL = 24;
const HOUR_SPAN = [50, 42, 36, 32];
const CLOCKS = [1, 3, 3, 3];
const MAX_HOURS = [2, 4, 6, 8];
const NOTE_TICKS = 2;
const NOTE_WOBBLE = 3;
const REPLY_WITHIN = 20;
const DROP_MIN = 4;
const DROP_MAX = 14;
const HIGH = 100;
const LOW = 92;

const clockAt = (spec, tick) => spec.clocks.findIndex((clock) => tick >= clock.start && tick < clock.start + clock.span);

export default {
  id: "cuckoo-clock",
  category: "voice",
  verb: "Sing the hours",
  cast: 1,
  scales: true,
  sensors: ["pitch"],
  length: "medium",
  timeout: "score",
  signals: ["pitch"],
  player: ["pitch", "count", "pct"],
  shared: ["clock", "cursor"],

  setup(rng, { level }) {
    const clocks = [];
    let start = 0;
    for (let i = 0; i < CLOCKS[level]; i++) {
      const hours = level === 0 ? 2 : rng.int(2, MAX_HOURS[level]);
      const span = LEAD[level] + hours * HOUR_SPAN[level] + TAIL;
      clocks.push({ start, span, hours, lead: LEAD[level], hourSpan: HOUR_SPAN[level], tint: rng.int(0, 359) });
      start += span;
    }
    return { level, clocks, total: start };
  },

  start(spec, cast) {
    return {
      clock: 0, into: 0, points: 0, finished: false,
      members: Array.from({ length: cast }, () => ({ pitch: 0, cur: null, notes: [], counts: spec.clocks.map(() => 0), pressed: false, pressAt: -999, low: false, done: 0 })),
      good: [], bad: [], beat: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const index = clockAt(spec, tick);
    if (index < 0) { state.finished = true; return; }
    state.clock = index;
    state.into = tick - spec.clocks[index].start;
    state.members.forEach((member, j) => {
      const act = Boolean(input[j]?.act);
      if (act && !member.pressed) { member.low = tick - member.pressAt <= REPLY_WITHIN; member.pressAt = tick; }
      member.pressed = act;
      const heard = input[j]?.pitch || 0;
      const pitch = heard || (act ? (member.low ? LOW : HIGH) : 0);
      member.pitch = pitch;
      const cur = member.cur;
      if (pitch === 0) {
        if (cur && ++cur.gap > 2) member.cur = null;
        return;
      }
      if (cur && Math.abs(pitch - cur.p) <= NOTE_WOBBLE) { cur.gap = 0; cur.n += 1; } else member.cur = { p: pitch, n: 1, gap: 0 };
      if (member.cur.n !== NOTE_TICKS) return;
      const last = member.notes[member.notes.length - 1];
      const drop = last ? last.p - member.cur.p : 0;
      if (last && !last.used && tick - last.at <= REPLY_WITHIN && drop >= DROP_MIN && drop <= DROP_MAX) {
        last.used = true;
        member.notes.push({ p: member.cur.p, at: tick, used: true });
        member.counts[index] += 1;
        if (member.counts[index] <= spec.clocks[index].hours) state.good.push(j);
        else state.bad.push(j);
        state.beat = true;
      } else member.notes.push({ p: member.cur.p, at: tick, used: false });
      if (member.notes.length > 4) member.notes.shift();
    });
    const clock = spec.clocks[index];
    if (tick === clock.start + clock.span - 1) {
      const mean = state.members.reduce((sum, member) => {
        const off = Math.abs(member.counts[index] - clock.hours);
        return sum + (off === 0 ? 1 : off === 1 ? 0.4 : 0);
      }, 0) / Math.max(1, state.members.length);
      state.points += mean;
      state.members.forEach((member) => { member.done += Math.abs(member.counts[index] - clock.hours) === 0 ? 1 : 0; });
      if (index === spec.clocks.length - 1) state.finished = true;
    }
  },

  publish(state, out) {
    out.shared.clock = state.clock;
    out.shared.cursor = state.into;
    state.members.forEach((member, j) => {
      out.player[j].pitch = Math.min(255, member.pitch);
      out.player[j].count = Math.min(255, member.counts[state.clock] ?? 0);
      out.player[j].pct = Math.round((member.done / member.counts.length) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => Math.min(1, state.points / spec.clocks.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const index = clockAt(spec, tick);
    if (index < 0) return { act: 0, pitch: 0 };
    const clock = spec.clocks[index];
    const into = tick - clock.start - clock.lead;
    if (into < 0) return { act: 0, pitch: 0 };
    const hour = Math.floor(into / clock.hourSpan);
    if (hour >= clock.hours) return { act: 0, pitch: 0 };
    const at = into % clock.hourSpan;
    if (at < 4) return { act: 1, pitch: HIGH };
    if (at >= 8 && at < 12) return { act: 1, pitch: LOW };
    return { act: 0, pitch: 0 };
  },
};
