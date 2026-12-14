// Whose Parcel: each parcel fits one of three doors by a hidden feature; the cast learns which from nods and frowns.
const LEAD = 20;
// A tap in the first ticks of a parcel was meant for the one before.
const GRACE = 4;
const REACT = 8;
const LINGER = 20;
// By level; level 0 is the practice: three slow parcels, and the doors differ in colour alone.
const COUNT = [3, 8, 10, 12];
const SPAN = [70, 100, 84, 72];
const FREE = [0, 2, 2, 2];
const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

// One number for a tap: which door, and a counter so that the same door twice is two taps.
export const encode = (counter, door) => (counter % 60) * 4 + door + 1;

function settle(state, spec, member, j, index, door) {
  const parcel = spec.parcels[index];
  const hit = door === parcel.right;
  member.at = index;
  member.door = door + 1;
  member.mark = hit ? 1 : 2;
  if (!parcel.free && hit) member.right += 1;
  (hit ? state.good : state.bad).push(j);
}

export default {
  id: "whose-parcel",
  category: "brain",
  verb: "Find the right door",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["pick"],
  player: ["right", "door", "mark"],
  shared: ["index", "cursor"],

  setup(rng, { level }) {
    // looks[f][door]: what feature f (colour, shape, ribbons) is on that door's sample.
    const looks = [0, 1, 2].map(() => rng.shuffle([0, 1, 2]));
    if (level === 0) for (const f of [1, 2]) looks[f] = [0, 1, 2].fill(rng.int(0, 2));
    const first = level === 0 ? 0 : rng.int(0, 2);
    const second = level === 3 ? (first + rng.int(1, 2)) % 3 : first;
    const half = COUNT[level] / 2;
    const parcels = [];
    let order = [];
    let last = null;
    for (let i = 0; i < COUNT[level]; i++) {
      if (!order.length) { order = rng.shuffle(ORDERS); if (order[order.length - 1] === last) order.reverse(); }
      // doors[f]: the door this parcel's feature f points to, a different door for each feature.
      const doors = last = order.pop();
      const changed = level === 3 && i >= half;
      parcels.push({ look: doors.map((door, f) => looks[f][door]), right: doors[changed ? second : first], free: (changed ? i - half : i) < FREE[level] });
    }
    return {
      level, span: SPAN[level], parcels,
      samples: [0, 1, 2].map((door) => looks.map((feature) => feature[door])),
      scored: parcels.filter((parcel) => !parcel.free).length,
      total: LEAD + COUNT[level] * SPAN[level],
    };
  },

  start(spec, cast) {
    return {
      index: -1, cursor: 0, count: spec.parcels.length, tail: 0, finished: false, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ last: 0, at: -1, door: 0, mark: 0, right: 0 })),
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    const n = spec.parcels.length;
    const index = Math.min(n, Math.floor((tick - LEAD) / spec.span));
    if (index > state.index) {
      // A parcel that left with no door chosen is a frown.
      if (state.index >= 0) state.members.forEach((member, j) => { if (member.at < state.index) settle(state, spec, member, j, state.index, -1); });
      state.index = index;
    }
    const live = index >= 0 && index < n;
    state.cursor = live ? tick - LEAD - index * spec.span : 0;
    state.members.forEach((member, j) => {
      const pick = input[j]?.pick ?? 0;
      if (pick === member.last) return;
      member.last = pick;
      const door = (pick & 3) - 1;
      if (door >= 0 && live && state.cursor >= GRACE && member.at < index) settle(state, spec, member, j, index, door);
    });
    if (index >= n) state.finished = true;
    else if (state.members.every((member) => member.at === n - 1) && ++state.tail > LINGER) state.finished = true;
  },

  publish(state, out) {
    out.shared.index = Math.max(0, Math.min(state.count, state.index));
    out.shared.cursor = state.cursor;
    state.members.forEach((member, j) => {
      const shown = member.at === state.index;
      out.player[j].right = member.right;
      out.player[j].door = shown ? member.door : 0;
      out.player[j].mark = shown ? member.mark : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.min(1, member.right / Math.max(1, spec.scored)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const index = Math.floor((tick - LEAD - REACT) / spec.span);
    if (index < 0) return { act: 0, pick: 0 };
    const k = Math.min(index, spec.parcels.length - 1);
    return { act: 0, pick: encode(k + 1, spec.parcels[k].right) };
  },
};
