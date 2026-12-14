// Snow Charades: one caroller acts a word without a sound, the others tap it among four word buttons before the ring closes.
export const MOVES = ["WAVING", "CLAPPING", "JUMPING", "SHIVERING", "SLEEPING", "SHOVELLING", "CONDUCTING", "BOWING"];
const PLAIN = ["WAVING", "SHIVERING", "JUMPING", "SLEEPING", "CLAPPING", "SHOVELLING"];
const ALIKE = [["WAVING", "CONDUCTING", "CLAPPING", "SHOVELLING"], ["SHIVERING", "JUMPING", "SLEEPING", "BOWING"], ["CONDUCTING", "WAVING", "BOWING", "SHOVELLING"]];
const PARTS = ["CLAPPING", "BOWING", "WAVING", "JUMPING", "SHIVERING"];
const WORDS = [1, 3, 4, 5];
const SPAN = [150, 130, 110, 100];
const GAP = 12;

export const slotOf = (spec, tick) => {
  const at = Math.floor(tick / (spec.span + GAP));
  const into = tick - at * (spec.span + GAP);
  return { at, into, open: at < spec.rounds.length && into < spec.span };
};

export default {
  id: "snow-charades",
  category: "body",
  verb: "Guess the charade",
  cast: 3,
  scales: true,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick", "lock"],
  player: ["right", "seen"],
  shared: ["word", "into", "span", "actor"],

  setup(rng, { level, cast }) {
    const rounds = [];
    let last = "";
    for (let i = 0; i < WORDS[level]; i++) {
      let word;
      let options;
      if (level === 0) { word = "WAVING"; options = ["WAVING", "JUMPING"]; }
      else if (level === 3) {
        const make = () => `${rng.pick(PARTS)} THEN ${rng.pick(PARTS)}`;
        do word = make(); while (word === last || word.split(" THEN ")[0] === word.split(" THEN ")[1]);
        const first = word.split(" THEN ")[0];
        const rest = new Set();
        while (rest.size < 3) {
          const other = rng.int(0, 1) ? `${first} THEN ${rng.pick(PARTS)}` : make();
          if (other !== word && other.split(" THEN ")[0] !== other.split(" THEN ")[1]) rest.add(other);
        }
        options = rng.shuffle([word, ...rest]);
      } else {
        const pool = level === 1 ? PLAIN : rng.pick(ALIKE);
        do word = rng.pick(pool); while (word === last);
        options = level === 1 ? rng.shuffle([word, ...rng.shuffle(PLAIN.filter((each) => each !== word)).slice(0, 3)]) : rng.shuffle(pool.slice());
      }
      last = word;
      rounds.push({ word, options, answer: options.indexOf(word), actor: cast > 1 ? i % cast : -1 });
    }
    return { level, span: SPAN[level], rounds, total: rounds.length * (SPAN[level] + GAP) };
  },

  start(spec, cast) {
    return {
      spec, at: slotOf(spec, 0),
      members: Array.from({ length: cast }, () => ({ lock: 0, got: spec.rounds.map(() => -1) })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const at = slotOf(spec, tick);
    state.at = at;
    if (at.at >= spec.rounds.length) { state.finished = true; return; }
    if (at.into === 0) state.beat = true;
    const round = spec.rounds[at.at];
    state.members.forEach((member, j) => {
      const lock = input[j]?.lock || 0;
      if (lock === member.lock) return;
      member.lock = lock;
      if (!at.open || j === round.actor || member.got[at.at] >= 0) return;
      const hit = (input[j]?.pick || 0) - 1 === round.answer;
      member.got[at.at] = hit ? 1 : 0;
      (hit ? state.good : state.bad).push(j);
    });
  },

  publish(state, out) {
    out.shared.word = Math.min(state.at.at, state.spec.rounds.length - 1);
    out.shared.into = state.at.into;
    out.shared.span = state.spec.span;
    out.shared.actor = state.spec.rounds[out.shared.word].actor + 1;
    state.members.forEach((member, j) => {
      out.player[j].right = member.got.filter((each) => each === 1).length;
      out.player[j].seen = state.at.at < state.spec.rounds.length ? member.got[state.at.at] + 1 : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    let sum = 0;
    let count = 0;
    state.members.forEach((member, j) => {
      spec.rounds.forEach((round, i) => {
        if (round.actor === j) return;
        count += 1;
        if (member.got[i] === 1) sum += 1;
      });
    });
    return count ? sum / count : 0;
  },

  done: (state) => state.finished,

  perfect(spec, tick, j) {
    const at = slotOf(spec, Math.max(0, tick));
    const index = Math.min(at.at, spec.rounds.length - 1);
    const round = spec.rounds[index];
    if (round.actor === j) return { act: 0 };
    const locked = at.at >= spec.rounds.length || at.into >= 30 ? index + 1 : index;
    return { act: 0, pick: round.answer + 1, lock: locked };
  },
};
