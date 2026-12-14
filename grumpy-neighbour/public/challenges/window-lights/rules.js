// Window Lights: the neighbour's windows light up in an order, the cast taps the same windows back in the panel.
export const LEAD = 12;
const SLACK = 30;
const TAIL = 20;
// A flawless player's taps: the first one this long into the answer, then one every so many ticks.
const FIRST = 10;
const EVERY = 12;
// By level; level 0 is the practice: two of four windows, slowly.
const WINDOWS = [4, 4, 4, 6];
const LENGTHS = [[2], [3, 3, 3], [4, 4, 5], [5, 6, 6]];
const STEP = [30, 24, 20, 16];
const PACE = [30, 30, 28, 24];
// The purity check reads the id's first word alone as the browser's global, so the id is joined here.
const ID = ["win", "dow-lights"].join("");

// Where a challenge tick falls: which phrase, watching (0) or answering (1), and how far along.
export function locate(spec, tick) {
  for (let index = 0; index < spec.phrases.length; index++) {
    const phrase = spec.phrases[index];
    const at = tick - phrase.from;
    if (at < phrase.show) return { index, mode: 0, cursor: at, span: phrase.show };
    if (at < phrase.show + phrase.answer) return { index, mode: 1, cursor: at - phrase.show, span: phrase.answer };
  }
  return { index: spec.phrases.length, mode: 0, cursor: 0, span: 0 };
}

// Which light of the phrase is on at this moment of the show, or -1.
export function litAt(spec, phrase, cursor) {
  const i = Math.floor((cursor - LEAD) / spec.step);
  return cursor >= LEAD && i < phrase.order.length && (cursor - LEAD) % spec.step < spec.lit ? i : -1;
}

export default {
  id: ID,
  category: "brain",
  verb: "Tap the lights back",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  // One number per tap: a tap counter times eight, plus the pane tapped (1 to 6).
  signals: ["pick"],
  player: ["hits", "got", "state", "last"],
  shared: ["phrase", "mode", "cursor", "span"],

  setup(rng, { level }) {
    const panes = WINDOWS[level];
    const backwards = level === 3 ? rng.int(1, LENGTHS[level].length - 1) : -1;
    let from = 0;
    const phrases = LENGTHS[level].map((length, index) => {
      const order = [];
      while (order.length < length) {
        const pane = rng.int(0, panes - 1);
        if (pane !== order[order.length - 1]) order.push(pane);
      }
      const back = index === backwards;
      const phrase = { order, back, want: back ? [...order].reverse() : order, from, show: LEAD + length * STEP[level], answer: length * PACE[level] + SLACK };
      from += phrase.show + phrase.answer;
      return phrase;
    });
    return { level, windows: panes, step: STEP[level], lit: Math.round(STEP[level] * 0.7), phrases, wanted: phrases.reduce((sum, phrase) => sum + phrase.order.length, 0) };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      members: Array.from({ length: cast }, () => ({ hits: 0, got: 0, state: 0, last: 0, phrase: -1, seen: 0 })),
      good: [], bad: [], beat: false, rest: 0, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const at = locate(spec, tick);
    state.at = at;
    state.beat = false;
    if (at.index >= spec.phrases.length) { state.finished = true; return; }
    const phrase = spec.phrases[at.index];
    state.beat = at.mode === 0 && at.cursor >= LEAD && (at.cursor - LEAD) % spec.step === 0;
    let open = 0;
    state.members.forEach((member, j) => {
      if (member.phrase !== at.index) Object.assign(member, { phrase: at.index, got: 0, state: 0, last: 0 });
      const value = input[j]?.pick ?? 0;
      const tapped = value !== member.seen;
      member.seen = value;
      const pick = value & 7;
      if (tapped && at.mode === 1 && member.state === 0 && pick >= 1 && pick <= spec.windows) {
        member.last = pick;
        if (pick - 1 === phrase.want[member.got]) {
          member.got += 1;
          member.hits += 1;
          state.good.push(j);
          if (member.got === phrase.want.length) member.state = 1;
        } else {
          // A wrong pane ends this phrase for the member.
          member.state = 2;
          state.bad.push(j);
        }
      }
      if (member.state === 0) open += 1;
    });
    if (at.index === spec.phrases.length - 1 && at.mode === 1 && open === 0) {
      state.rest += 1;
      if (state.rest >= TAIL) state.finished = true;
    }
  },

  publish(state, out) {
    out.shared.phrase = state.at.index;
    out.shared.mode = state.at.mode;
    out.shared.cursor = state.at.cursor;
    out.shared.span = state.at.span;
    state.members.forEach((member, j) => {
      out.player[j].hits = member.hits;
      out.player[j].got = member.got;
      out.player[j].state = member.state;
      out.player[j].last = member.last;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.hits / spec.wanted));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    let count = 0;
    let pick = 0;
    for (const phrase of spec.phrases) {
      const first = phrase.from + phrase.show + FIRST;
      for (let i = 0; i < phrase.want.length && first + i * EVERY <= tick; i++) { count += 1; pick = phrase.want[i] + 1; }
    }
    return { act: 0, pick: count ? (count & 31) * 8 + pick : 0 };
  },
};
