// Laa or Shh: each stretch of the lane asks for a sung LAAA, a hissed SHHH or silence, and the host checks which it hears.
export const QUIET = 0;
export const LAA = 1;
export const SHH = 2;
export const UNCLEAR = 3;
export const LOUD_AT = 90;
// What the "kind" signal carries for each sound.
export const KIND = { [LAA]: 100, [SHH]: 200 };
const PERFECT = 220;
const LEAD = 30;
const TAIL = 12;
// By level: how many sounds, their length, the pause between two, how often the pause is left out, the free ticks at a change.
const TABLE = [
  { count: 2, min: 54, max: 66, pause: [30, 36], join: 0, grace: 20 },
  { count: 8, min: 45, max: 60, pause: [30, 40], join: 0, grace: 20 },
  { count: 10, min: 44, max: 56, pause: [26, 32], join: 0.3, grace: 20 },
  { count: 12, min: 40, max: 50, pause: [20, 26], join: 0.5, grace: 20 },
];

export function partAt(spec, tick) {
  for (let index = 0; index < spec.parts.length; index++) {
    const part = spec.parts[index];
    if (tick < part.from + part.len) return { index, part, into: tick - part.from };
  }
  return null;
}

const each = (member, spec) => Math.max(0, Math.min(1, (member.hit - member.mixed * 0.5 - member.noise) / Math.max(1, spec.sound)));

export default {
  id: "laa-or-shh",
  category: "voice",
  verb: "Sing or shush",
  cast: 1,
  sensors: ["level"],
  length: "medium",
  timeout: "score",
  signals: ["level", "kind"],
  player: ["level", "call", "pct"],
  shared: ["cursor", "want"],

  setup(rng, { level }) {
    const row = TABLE[level];
    const parts = [{ kind: QUIET, len: LEAD, from: 0 }];
    const add = (kind, len) => { const last = parts[parts.length - 1]; parts.push({ kind, len, from: last.from + last.len }); };
    let kind = level === 0 ? LAA : rng.pick([LAA, SHH]);
    for (let i = 0; i < row.count; i++) {
      add(kind, rng.int(row.min, row.max));
      if (i === row.count - 1) break;
      const joined = rng.next() < row.join;
      if (!joined) add(QUIET, rng.int(row.pause[0], row.pause[1]));
      // With no pause the sound must change; after a pause the same one may come again.
      const again = rng.next() < 0.3;
      if (joined || level === 0 || !again) kind = LAA + SHH - kind;
    }
    add(QUIET, TAIL);
    const end = parts[parts.length - 1];
    const sound = parts.filter((part) => part.kind !== QUIET).reduce((sum, part) => sum + Math.max(0, part.len - row.grace), 0);
    return { level, grace: row.grace, parts, total: end.from + end.len, sound };
  },

  start(spec, cast) {
    return {
      spec, tick: 0, want: QUIET,
      members: Array.from({ length: cast }, () => ({ level: 0, call: QUIET, hit: 0, mixed: 0, noise: 0, part: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    const at = partAt(spec, tick);
    if (!at) { state.finished = true; state.want = QUIET; return; }
    const { part, into } = at;
    state.want = part.kind;
    state.beat = into === 0 && part.kind !== QUIET;
    const judged = Math.max(1, part.len - spec.grace);
    state.members.forEach((member, j) => {
      const kind = input[j]?.kind || 0;
      member.level = input[j]?.level || 0;
      member.call = member.level < LOUD_AT ? QUIET : kind >= 150 ? SHH : kind >= 50 ? LAA : UNCLEAR;
      if (into === 0) member.part = 0;
      // The first ticks of a stretch are free: nobody changes sound in no time.
      if (into >= spec.grace) {
        if (part.kind === QUIET) { if (member.call !== QUIET) member.noise += 1; }
        else if (member.call === part.kind) { member.hit += 1; member.part += 1; }
        else if (member.call === LAA || member.call === SHH) member.mixed += 1;
      }
      if (into === part.len - 1 && part.kind !== QUIET) (member.part >= judged * 0.7 ? state.good : state.bad).push(j);
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = Math.min(state.tick, state.spec.total);
    out.shared.want = state.want;
    state.members.forEach((member, j) => {
      out.player[j].level = member.level;
      out.player[j].call = member.call;
      out.player[j].pct = Math.round(each(member, state.spec) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => state.members.reduce((sum, member) => sum + each(member, spec), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const kind = partAt(spec, tick)?.part.kind ?? QUIET;
    return { act: 0, level: kind ? PERFECT : 0, kind: KIND[kind] ?? 0 };
  },
};
