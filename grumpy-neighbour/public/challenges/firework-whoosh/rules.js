// Firework Whoosh: slide the voice up as the rocket climbs, hush at the top, then shout BANG on the mark.
const LEAD = 24;
const GRACE = 6;
const HANG = 42;
const QUIET = 14;
const EARLY = 6;
const LATE = 16;
const REST = 22;
const TAIL = 12;
const LOUD = 40;
// By level; level 0 is the practice: one slow rocket with a long climb. A star slides down and has no bang.
const ROCKETS = [1, 2, 3, 2];
const STARS = [0, 0, 0, 1];
const CLIMB = [[66, 78], [48, 60], [36, 48], [28, 40]];
const RISE = [8, 10, 14, 16];

const clamp = (value) => Math.max(0, Math.min(1, value));
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
export const itemAt = (spec, tick) => spec.items.find((item) => tick < item.end) ?? null;
// The pitch the button stands in with, in quarter-tones: it slides with the rocket.
const glide = (spec, item, tick) => {
  const part = clamp((tick - item.from) / item.len);
  return spec.low + Math.round(spec.rise * 2.5 * (item.star ? 1 - part : part));
};
const fresh = () => ({ climb: 0, first: [], final: [], sound: 0, hush: [], peak: 0 });

export default {
  id: "firework-whoosh",
  category: "voice",
  verb: "Wheee… then BANG",
  cast: "all",
  sensors: ["level"],
  length: "short",
  timeout: "score",
  signals: ["pitch", "level"],
  player: ["level", "pitch", "climb", "last", "pct"],
  shared: ["cursor"],

  setup(rng, { level }) {
    const items = [];
    let at = 0;
    for (let i = 0; i < ROCKETS[level] + STARS[level]; i++) {
      const star = i >= ROCKETS[level];
      const from = at + LEAD;
      const len = rng.int(CLIMB[level][0], CLIMB[level][1]);
      const top = from + len;
      const judge = top + HANG + LATE;
      const bang = star ? -1 : top + HANG;
      items.push({ star, start: at, from, len, top, bang, hush: star ? judge : bang - EARLY, judge, end: judge + REST, tint: rng.int(0, 7) });
      at = judge + REST;
    }
    return { level, rise: RISE[level], low: rng.int(30, 50), items, total: at - REST + TAIL };
  },

  start(spec, cast) {
    return {
      spec, tick: 0,
      members: Array.from({ length: cast }, () => ({ sum: 0, last: 0, level: 0, pitch: 0, ...fresh() })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    const item = itemAt(spec, tick);
    if (!item || tick >= spec.total - 1) state.finished = true;
    if (!item) return;
    state.beat = tick === item.bang;
    const way = item.star ? -1 : 1;
    const judged = item.len - GRACE;
    const third = Math.floor(judged / 3);
    const climbing = tick >= item.from && tick < item.top;
    state.members.forEach((member, j) => {
      const act = input[j]?.act ? 1 : 0;
      const level = Math.max(input[j]?.level || 0, act * 255);
      const pitch = climbing ? Math.min(255, input[j]?.pitch || (act ? glide(spec, item, tick) : 0)) : 0;
      if (tick === item.start) Object.assign(member, fresh());
      member.level = level;
      member.pitch = pitch;
      // The first ticks of the climb are free; only ticks with a clear pitch are judged.
      if (pitch > 0 && tick >= item.from + GRACE) {
        member.sound += 1;
        if (tick < item.from + GRACE + third) member.first.push(pitch);
        else if (member.first.length >= 2) member.climb = clamp((way * (pitch - median(member.first))) / spec.rise);
        if (tick >= item.top - third) member.final.push(pitch);
      }
      if (tick >= item.top + QUIET && tick < item.hush) member.hush.push(level);
      if (!item.star && tick >= item.hush) member.peak = Math.max(member.peak, level);
      if (tick !== item.judge) return;
      const slide = member.first.length >= 2 && member.final.length >= 2
        ? clamp((way * (median(member.final) - median(member.first))) / spec.rise) * clamp(member.sound / (judged * 0.4))
        : 0;
      const floor = Math.min(...member.hush);
      const hushed = member.hush.filter((value) => value < Math.min(floor + LOUD, 128)).length >= member.hush.length * 0.6;
      const got = item.star ? slide * (hushed ? 1 : 0.5) : (slide + (hushed && member.peak >= floor + LOUD ? 1 : 0)) / 2;
      member.last = got;
      member.sum += got;
      (got >= 0.75 ? state.good : state.bad).push(j);
    });
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    state.members.forEach((member, j) => {
      out.player[j].level = member.level;
      out.player[j].pitch = member.pitch;
      out.player[j].climb = Math.round(member.climb * 100);
      out.player[j].last = Math.round(member.last * 100);
      out.player[j].pct = Math.round(clamp(member.sum / state.spec.items.length) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + clamp(member.sum / spec.items.length), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const item = itemAt(spec, tick);
    if (item && tick >= item.from && tick < item.top) return { act: 1, level: 220, pitch: glide(spec, item, tick) };
    if (item && !item.star && tick >= item.bang && tick < item.bang + 3) return { act: 1, level: 220, pitch: 0 };
    return { act: 0, level: 0, pitch: 0 };
  },
};
