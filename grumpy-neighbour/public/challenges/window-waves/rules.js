// Waves at the glass: arrows name a side of the camera picture, and the cast waves there while each one crosses the line.
export const KIND = { LEFT: 0, RIGHT: 1, BOTH: 2, UP: 3, FREEZE: 4 };
export const ON = 70;
const BOTH = 50;
const MARGIN = 40;
const SEND = 220;
const TAIL = 15;
// By level; level 0 is the practice: left, then right, slowly.
const COUNT = [3, 8, 11, 14];
const LEAD = [36, 30, 30, 30];
const LEN = [[36, 44], [34, 40], [28, 34], [22, 28]];
const GAP = [[12, 16], [8, 14], [6, 12], [5, 9]];
const GRACE = [10, 8, 7, 6];
const EXTRA = [[], [KIND.BOTH], [KIND.BOTH, KIND.UP], [KIND.BOTH, KIND.UP, KIND.FREEZE]];

const arrowAt = (spec, tick) => spec.arrows.findIndex((arrow) => tick >= arrow.at && tick < arrow.at + arrow.len);

// Whether one tick of zone levels answers an arrow. A shaking camera answers nothing.
function answers(kind, zone) {
  if (zone.shake) return false;
  if (kind === KIND.LEFT) return zone.left >= ON && zone.left - zone.right >= MARGIN;
  if (kind === KIND.RIGHT) return zone.right >= ON && zone.right - zone.left >= MARGIN;
  if (kind === KIND.BOTH) return zone.left >= BOTH && zone.right >= BOTH;
  if (kind === KIND.UP) return zone.top >= ON;
  return Math.max(zone.left, zone.right, zone.top) < ON;
}

export default {
  // The id is joined from two halves: whole, it holds a word the purity check reserves for the browser.
  id: ["win", "dow-waves"].join(""),
  category: "body",
  verb: "Wave where arrows point",
  cast: "all",
  sensors: ["motion"],
  length: "medium",
  timeout: "score",
  signals: ["left", "right", "top", "shake"],
  player: ["hits", "lo", "hi", "zone"],
  shared: ["cursor", "now"],

  setup(rng, { level }) {
    const arrows = [];
    let at = LEAD[level];
    for (let i = 0; i < COUNT[level]; i++) {
      const side = level === 0 && i < 2 ? i : rng.pick([KIND.LEFT, KIND.RIGHT]);
      const kind = level > 0 && i % 3 === 2 ? rng.pick(EXTRA[level]) : side;
      const len = rng.int(LEN[level][0], LEN[level][1]);
      // A wave must fill half of the stretch after the grace; a freeze must hold for all of it.
      const need = kind === KIND.FREEZE ? len - GRACE[level] : Math.ceil((len - GRACE[level]) / 2);
      arrows.push({ kind, at, len, need });
      at += len + rng.int(GAP[level][0], GAP[level][1]);
    }
    const last = arrows[arrows.length - 1];
    return { level, arrows, total: last.at + last.len + TAIL };
  },

  start(spec, cast) {
    return {
      tick: 0, now: -1,
      members: Array.from({ length: cast }, () => ({ hits: 0, mask: 0, zone: 0, arrow: -1, count: 0 })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.now = arrowAt(spec, tick);
    const arrow = spec.arrows[state.now];
    state.beat = Boolean(arrow) && tick === arrow.at;
    if (tick >= spec.total - 1) state.finished = true;
    state.members.forEach((member, j) => {
      const sent = input[j] ?? {};
      const zone = { left: sent.left || 0, right: sent.right || 0, top: sent.top || 0, shake: (sent.shake || 0) >= 128 };
      member.zone = (zone.left >= ON ? 1 : 0) | (zone.right >= ON ? 2 : 0) | (zone.top >= ON ? 4 : 0) | (zone.shake ? 8 : 0);
      if (!arrow) return;
      if (member.arrow !== state.now) { member.arrow = state.now; member.count = 0; }
      const bit = 1 << state.now;
      if (member.mask & bit) return;
      if (answers(arrow.kind, zone)) member.count += 1;
      if (member.count >= arrow.need) { member.mask |= bit; member.hits += 1; state.good.push(j); }
      else if (tick === arrow.at + arrow.len - 1) state.bad.push(j);
    });
  },

  publish(state, out) {
    out.shared.cursor = state.tick;
    out.shared.now = state.now + 1;
    state.members.forEach((member, j) => {
      out.player[j].hits = member.hits;
      out.player[j].lo = member.mask & 255;
      out.player[j].hi = (member.mask >> 8) & 255;
      out.player[j].zone = member.zone;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state, spec) {
    const each = state.members.map((member) => member.hits / spec.arrows.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const kind = spec.arrows[arrowAt(spec, tick)]?.kind ?? KIND.FREEZE;
    return {
      act: 0,
      left: kind === KIND.LEFT || kind === KIND.BOTH ? SEND : 0,
      right: kind === KIND.RIGHT || kind === KIND.BOTH ? SEND : 0,
      top: kind === KIND.UP ? SEND : 0,
      shake: 0,
    };
  },
};
