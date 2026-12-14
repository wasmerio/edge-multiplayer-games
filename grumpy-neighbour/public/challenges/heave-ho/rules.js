// Heave Ho: a cursor sweeps numbered posts, and the whole cast presses once, together, as it passes one post.
const TAIL = 12;
const LEAD = 14;
const FADE = 14;
// By level; level 0 is the trial: one slow sweep with the post lit.
const SWEEPS = [1, 3, 4, 5];
const POSTS = [3, 3, 4, 5];
const REST = [30, 55, 38, 24];
const SPAN = [140, 90, 70, 62];
const FULL = [9, 8, 7, 6];

// Where a challenge tick falls: which sweep, agreeing (0), sweeping (1) or over (2), and the cursor.
export function locate(spec, tick) {
  const cycle = spec.rest + spec.span;
  const index = Math.floor(tick / cycle);
  if (index >= spec.sweeps.length) return { index: spec.sweeps.length - 1, mode: 2, cursor: spec.span };
  const at = tick - index * cycle;
  return at < spec.rest ? { index, mode: 0, cursor: 0 } : { index, mode: 1, cursor: at - spec.rest };
}

const clamp = (value) => Math.max(0, Math.min(1, value));

// One sweep: the worst distance of any first press from the best post, less a little for every extra press.
function judge(spec, sweep, members) {
  if (members.some((member) => member.at < 0)) return 0;
  const targets = spec.show ? [sweep.posts[sweep.lit]] : sweep.posts;
  const off = Math.min(...targets.map((post) => Math.max(...members.map((member) => Math.abs(member.at - post)))));
  const extra = members.reduce((sum, member) => sum + member.extra, 0) / members.length;
  return clamp(1 - Math.max(0, off - spec.full) / FADE - extra * 0.25);
}

export default {
  id: "heave-ho",
  category: "fingers",
  verb: "Heave all together",
  cast: "all",
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: [],
  player: ["pressed", "at", "extra"],
  shared: ["sweep", "mode", "cursor", "last", "count", "moved"],

  setup(rng, { level, cast }) {
    const span = SPAN[level];
    const posts = POSTS[level];
    const slot = (span - 10 - LEAD) / posts;
    const sweeps = Array.from({ length: SWEEPS[level] }, () => ({
      posts: Array.from({ length: posts }, (_, i) => Math.round(LEAD + slot * (i + 0.5) + (rng.next() - 0.5) * slot * 0.3)),
      lit: rng.int(0, posts - 1),
    }));
    // Alone or in the trial the neighbour lights the post; a party agrees on one aloud.
    return { level, show: level === 0 || cast === 1, span, rest: REST[level], full: FULL[level], sweeps, total: sweeps.length * (REST[level] + span) + TAIL };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      members: Array.from({ length: cast }, () => ({ at: -1, extra: 0 })),
      scores: [], last: 0, good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const at = locate(spec, tick);
    state.at = at;
    if (at.mode === 2) { state.finished = tick >= spec.total - 1; return; }
    if (at.mode === 0) return;
    if (at.cursor === 0) {
      for (const member of state.members) { member.at = -1; member.extra = 0; }
      state.beat = true;
    }
    state.members.forEach((member, j) => {
      if (!input[j]?.tap) return;
      if (member.at < 0) member.at = at.cursor;
      else member.extra += 1;
    });
    if (at.cursor !== spec.span - 1) return;
    state.last = judge(spec, spec.sweeps[at.index], state.members);
    state.scores.push(state.last);
    state.members.forEach((_, j) => (state.last >= 0.9 ? state.good : state.bad).push(j));
  },

  publish(state, out) {
    out.shared.sweep = state.at.index;
    out.shared.mode = state.at.mode;
    out.shared.cursor = state.at.cursor;
    out.shared.last = Math.round(state.last * 100);
    out.shared.count = state.scores.length;
    out.shared.moved = state.scores.filter((score) => score >= 0.9).length;
    state.members.forEach((member, j) => {
      out.player[j].pressed = member.at >= 0 ? 1 : 0;
      out.player[j].at = Math.max(0, member.at);
      out.player[j].extra = Math.min(255, member.extra);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score: (state, spec) => clamp(state.scores.reduce((sum, value) => sum + value, 0) / spec.sweeps.length),

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = locate(spec, tick);
    return { act: at.mode === 1 && at.cursor === spec.sweeps[at.index].posts[spec.sweeps[at.index].lit] ? 1 : 0 };
  },
};
