// Santa's List: a list of gifts shows, then hides; the cast types every gift it remembers, and the party's finds are pooled.
const SHORT = ["sled", "doll", "drum", "kite", "ball", "book", "bike", "yoyo", "socks", "train", "teddy", "robot", "scarf", "candy", "piano", "puppy"];
const LONG = ["skates", "puzzle", "guitar", "rocket", "camera", "mittens", "crayons", "trumpet", "marbles", "blanket", "sweater", "perfume", "slippers", "necklace"];
// By level: short and long gifts on the list, ticks it shows, ticks of waiting before the typing; level 0 is the trial.
const SHORTS = [2, 3, 3, 3];
const LONGS = [0, 1, 3, 5];
const SHOW = [90, 150, 180, 180];
const WAIT = [0, 0, 0, 90];
const TRIAL_TYPING = 150;
const WORD = 20;
const TAIL = 15;

// What a device sends beside its finds, so a made-up value finds nothing.
export const sealOf = (key, mask) => (mask ? 1 + ((mask * 37 + key) % 251) : 0);
const count = (mask) => { let n = 0; for (let bits = mask; bits; bits >>= 1) n += bits & 1; return n; };

export default {
  id: "santas-list",
  category: "brain",
  verb: "Remember the gifts",
  cast: "all",
  sensors: ["text"],
  length: "medium",
  timeout: "score",
  signals: ["found", "seal"],
  player: ["found"],
  shared: ["found", "tick"],

  setup(rng, { level }) {
    const gifts = rng.shuffle([...rng.shuffle(SHORT).slice(0, SHORTS[level]), ...rng.shuffle(LONG).slice(0, LONGS[level])]);
    const open = SHOW[level] + WAIT[level];
    return { level, gifts, key: rng.int(0, 250), show: SHOW[level], open, end: level === 0 ? open + TRIAL_TYPING : 0 };
  },

  start(spec, cast) {
    return { tick: 0, found: 0, tail: 0, members: Array.from({ length: cast }, () => ({ found: 0, last: 0 })), good: [] };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.tick = tick;
    const all = (1 << spec.gifts.length) - 1;
    if (tick >= spec.open) {
      state.members.forEach((member, j) => {
        const mask = input[j]?.found || 0;
        const steady = mask === member.last;
        member.last = mask;
        // A find counts when it is on the list, sealed, and said on two ticks running.
        if (!mask || !steady || (mask & ~all) || input[j].seal !== sealOf(spec.key, mask)) return;
        member.found |= mask;
        if (member.found & ~state.found) { state.found |= member.found; state.good.push(j); }
      });
    }
    if (state.found === all) state.tail += 1;
  },

  publish(state, out) {
    out.shared.found = state.found;
    out.shared.tick = Math.min(65535, state.tick);
    state.members.forEach((member, j) => { out.player[j].found = member.found; });
    for (const j of state.good) out.good(j);
  },

  score: (state, spec) => count(state.found) / spec.gifts.length,

  done: (state, spec) => state.tail >= TAIL || (spec.end > 0 && state.tick + 1 >= spec.end),

  // Each performer starts at another gift, so a party fills the list from all sides.
  perfect(spec, tick, j = 0) {
    const n = spec.gifts.length;
    const typed = Math.max(0, Math.min(n, Math.floor((tick - spec.open) / WORD)));
    let mask = 0;
    for (let k = 0; k < typed; k++) mask |= 1 << ((j + k) % n);
    return { act: 0, found: mask, seal: sealOf(spec.key, mask) };
  },
};
