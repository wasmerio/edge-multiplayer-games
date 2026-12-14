// Giant and Mouse: two hellos set your home pitch and loudness line, then each stretch names a voice to do.
const LEAD = 15;
const HELLO = 40;
const DEFAULT = { home: 49, line: 140 };
const OFF = 4;
const VOICED = 0.4;
// Characters: [low or high, loud or soft]. 0 giant, 1 mouse, 2 grumpy mouse, 3 sleepy giant.
export const WHO = [{ high: false, loud: true }, { high: true, loud: false }, { high: true, loud: true }, { high: false, loud: false }];
const PICK = [[0], [0, 1, 2], [0, 1, 2, 3], [0, 1, 2, 3]];
// By level: stretches, length range, grace, loudness margin. Level 0 is the trial: one giant, one mouse.
const TABLE = [
  { count: 2, min: 60, max: 60, grace: 15, margin: 40 },
  { count: 3, min: 90, max: 120, grace: 15, margin: 35 },
  { count: 5, min: 80, max: 110, grace: 14, margin: 30 },
  { count: 7, min: 55, max: 80, grace: 12, margin: 25 },
];

const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : 0);
export const phaseAt = (spec, tick) => spec.phases.findIndex((phase) => tick < phase.from + phase.len);

export default {
  id: "giant-and-mouse",
  category: "voice",
  verb: "Be the voice",
  cast: 1,
  sensors: ["level", "pitch"],
  length: "medium",
  timeout: "score",
  signals: ["pitch", "level"],
  player: ["right", "pitch", "level"],
  shared: ["cursor", "home", "line"],

  setup(rng, { level }) {
    const row = TABLE[level];
    const phases = [{ kind: "lead", who: -1, from: 0, len: LEAD }, { kind: "soft", who: -1, from: LEAD, len: HELLO }, { kind: "loud", who: -1, from: LEAD + HELLO, len: HELLO }];
    let who = -1;
    for (let i = 0; i < row.count; i++) {
      const choices = level === 0 ? [i % 2] : PICK[level].filter((c) => c !== who);
      who = level === 0 ? choices[0] : rng.pick(choices);
      const last = phases[phases.length - 1];
      phases.push({ kind: "voice", who, from: last.from + last.len, len: rng.int(row.min, row.max) });
    }
    const end = phases[phases.length - 1];
    return { level, grace: row.grace, margin: row.margin, phases, total: end.from + end.len, home: DEFAULT.home, line: DEFAULT.line };
  },

  start(spec, cast) {
    return {
      tick: 0, home: DEFAULT.home, line: DEFAULT.line, judged: spec.phases.filter((phase) => phase.kind === "voice").length,
      members: Array.from({ length: cast }, () => ({ pitch: 0, level: 0, right: 0, soft: 0, loud: 0, pitches: [], levels: [], hellos: [] })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    state.tick = tick;
    const index = phaseAt(spec, tick);
    if (index < 0) { state.finished = true; return; }
    const phase = spec.phases[index];
    const into = tick - phase.from;
    state.beat = into === 0 && index > 0;
    state.members.forEach((member, j) => {
      member.pitch = input[j]?.pitch || 0;
      member.level = input[j]?.level || 0;
      if (into === 0) { member.pitches = []; member.levels = []; member.seen = 0; }
      if (phase.kind !== "lead" && into >= spec.grace) {
        member.seen += 1;
        if (member.pitch > 0) { member.pitches.push(member.pitch); member.levels.push(member.level); }
      }
      if (into !== phase.len - 1) return;
      const voiced = member.pitches.length >= Math.max(1, member.seen) * VOICED;
      if (phase.kind === "soft") member.hellos[0] = voiced ? { pitch: median(member.pitches), level: median(member.levels) } : null;
      if (phase.kind === "loud") member.hellos[1] = voiced ? { pitch: median(member.pitches), level: median(member.levels) } : null;
      if (phase.kind !== "voice") return;
      const [soft, loud] = member.hellos;
      const home = soft || loud ? (soft ?? loud).pitch : DEFAULT.home;
      const line = soft && loud && loud.level - soft.level >= 40 ? Math.round((soft.level + loud.level) / 2) : DEFAULT.line;
      state.home = home;
      state.line = line;
      const want = WHO[phase.who];
      const pitch = median(member.pitches);
      const level = median(member.levels);
      const right = voiced
        && (want.high ? pitch >= home + OFF : pitch <= home - OFF)
        && (want.loud ? level >= line + spec.margin : level <= line - spec.margin);
      if (right) { member.right += 1; state.good.push(j); } else state.bad.push(j);
    });
    if (tick >= spec.total - 1) state.finished = true;
  },

  publish(state, out) {
    out.shared.cursor = state.tick;
    out.shared.home = state.home;
    out.shared.line = state.line;
    state.members.forEach((member, j) => {
      out.player[j].right = member.right;
      out.player[j].pitch = member.pitch;
      out.player[j].level = member.level;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state) => state.members.reduce((sum, member) => sum + member.right / Math.max(1, state.judged), 0) / Math.max(1, state.members.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const phase = spec.phases[phaseAt(spec, tick)];
    if (!phase || phase.kind === "lead") return { act: 0, pitch: 0, level: 0 };
    if (phase.kind === "soft") return { act: 0, pitch: DEFAULT.home, level: 70 };
    if (phase.kind === "loud") return { act: 0, pitch: DEFAULT.home, level: 210 };
    const want = WHO[phase.who];
    return { act: 0, pitch: DEFAULT.home + (want.high ? 14 : -14), level: want.loud ? 235 : 40 };
  },
};
