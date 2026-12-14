// Owl Post: the owl hoots a message of short and long hoots, the cast hoots it back in order.
export const HEAD = 15;
export const LISTEN_SLOT = 30;
const COUNTS = [2, 3, 4, 5];
const MESSAGES = [1, 3, 2, 2];
const SLOT = [48, 48, 44, 36];
const SHORT_HOLD = 8;
const LONG_HOLD = 26;
const MIN_LEN = 3;
const LONG_AT = 16;
const GAP = 4;
const START = 3;

// Where a challenge tick falls: which message, listening (0) or answering (1), and how far along.
export function locate(spec, tick) {
  for (let index = 0; index < spec.msgs.length; index++) {
    const msg = spec.msgs[index];
    if (tick < msg.at + msg.end) {
      const at = tick - msg.at;
      return at < msg.answer ? { index, mode: 0, cursor: at } : { index, mode: 1, cursor: at - msg.answer };
    }
  }
  return { index: spec.msgs.length, mode: 0, cursor: 0 };
}

const rate = (member, state) => Math.max(0, Math.min(1, (member.right - member.extra * 0.25) / Math.max(1, state.asked)));

function close(state, member, j, msg) {
  if (!member.active) return;
  const len = member.len - member.gap;
  member.active = false;
  member.len = 0;
  member.gap = 0;
  if (len < MIN_LEN) return;
  const i = member.got.length;
  const kind = len < LONG_AT ? 0 : 1;
  member.got.push(kind);
  if (i >= msg.hoots.length) { member.extra += 1; state.bad.push(j); return; }
  if (kind === msg.hoots[i]) { member.right += 1; member.mask |= 1 << i; state.good.push(j); } else state.bad.push(j);
}

function hear(state, member, j, msg, level) {
  if (level >= member.line) {
    member.active = true;
    member.gap = 0;
    member.len += 1;
  } else if (member.active) {
    member.len += 1;
    if (level < member.line * 0.7) member.gap += 1; else member.gap = 0;
    if (member.gap >= GAP) close(state, member, j, msg);
  }
}

export default {
  id: "owl-post",
  category: "voice",
  verb: "Hoot it back",
  cast: 1,
  scales: true,
  sensors: ["level"],
  length: "medium",
  timeout: "score",
  signals: ["hoot"],
  player: ["level", "line", "len", "tried", "right", "pct"],
  shared: ["msg", "mode", "cursor"],

  setup(rng, { level }) {
    const n = COUNTS[level];
    const slot = SLOT[level];
    const msgs = [];
    let at = 0;
    for (let m = 0; m < MESSAGES[level]; m++) {
      const hoots = Array.from({ length: n }, () => rng.int(0, 1));
      if (hoots.every((hoot) => hoot === hoots[0])) hoots[rng.int(0, n - 1)] ^= 1;
      const answer = HEAD + n * LISTEN_SLOT + 10;
      const end = answer + 20 + n * slot;
      msgs.push({ hoots, at, answer, end });
      at += end;
    }
    return { level, slot, hide: level >= 2, owl: rng.int(0, 999), asked: n * MESSAGES[level], msgs, total: at };
  },

  start(spec, cast) {
    return {
      at: locate(spec, 0),
      asked: spec.asked,
      members: Array.from({ length: cast }, () => ({
        msg: -1, floor: 0, line: 128, active: false, len: 0, gap: 0, got: [], mask: 0, level: 0, right: 0, extra: 0,
      })),
      good: [], bad: [], beat: false, finished: false,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.beat = false;
    const at = locate(spec, tick);
    state.at = at;
    if (at.index >= spec.msgs.length) { state.finished = true; return; }
    const msg = spec.msgs[at.index];
    if (at.mode === 0) state.beat = at.cursor >= HEAD && (at.cursor - HEAD) % LISTEN_SLOT === 0 && (at.cursor - HEAD) / LISTEN_SLOT < msg.hoots.length;
    state.members.forEach((member, j) => {
      const heard = input[j]?.hoot || 0;
      member.level = Math.max(heard, input[j]?.act ? 255 : 0);
      if (member.msg !== at.index) { member.msg = at.index; member.got = []; member.mask = 0; member.active = false; member.len = 0; member.gap = 0; }
      if (at.mode === 0) {
        if (at.index === 0 && at.cursor < HEAD) {
          member.floor = Math.max(member.floor, heard);
          member.line = Math.max(110, Math.min(200, member.floor + 40));
        }
        return;
      }
      hear(state, member, j, msg, member.level);
      if (at.cursor === msg.end - msg.answer - 1) close(state, member, j, msg);
    });
  },

  publish(state, out) {
    out.shared.msg = state.at.index;
    out.shared.mode = state.at.mode;
    out.shared.cursor = state.at.cursor;
    state.members.forEach((member, j) => {
      out.player[j].level = member.level;
      out.player[j].line = member.line;
      out.player[j].len = Math.min(255, member.active ? member.len - member.gap : 0);
      out.player[j].tried = Math.min(255, member.got.length);
      out.player[j].right = member.mask;
      out.player[j].pct = Math.round(rate(member, state) * 100);
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
    if (state.beat) out.beat();
  },

  score(state) {
    const each = state.members.map((member) => rate(member, state));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state) => state.finished,

  perfect(spec, tick) {
    const at = locate(spec, tick);
    if (at.index >= spec.msgs.length || at.mode === 0) return { act: 0, hoot: 0 };
    const hoots = spec.msgs[at.index].hoots;
    const on = hoots.some((kind, i) => {
      const from = START + i * spec.slot;
      return at.cursor >= from && at.cursor < from + (kind ? LONG_HOLD : SHORT_HOLD);
    });
    return on ? { act: 1, hoot: 220 } : { act: 0, hoot: 0 };
  },
};
