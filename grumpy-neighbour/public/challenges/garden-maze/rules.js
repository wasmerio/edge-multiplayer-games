// Garden Maze: a hedge maze shows, its hedges fade, and the cast walks from the gate to the door from memory.
const SIDE = [3, 3, 4, 5];
const SHOW = [90, 120, 90, 60];
const GAP = [14, 9, 8, 7];
const LEAD = 10;
const PRACTICE = 240;
const WASTE = 0.09;
const FLASH = 9;
const DX = [0, 0, 1, 0, -1];
const DY = [0, -1, 0, 1, 0];

// Directions: 1 up, 2 right, 3 down, 4 left. The cell one step that way, or -1 past the edge.
export function next(n, cell, d) {
  const x = (cell % n) + DX[d];
  const y = Math.floor(cell / n) + DY[d];
  return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x;
}
export const isOpen = (open, cell, d) => (open[cell] & (1 << (d - 1))) !== 0;
// A step on the wire: its count and its direction in one number, so the two never part.
export const pack = (count, d) => 1 + (count % 63) * 4 + (d - 1);

function link(open, n, cell, d) {
  const to = next(n, cell, d);
  open[cell] |= 1 << (d - 1);
  open[to] |= 1 << ((d + 1) % 4);
  return to;
}

// Steps from one cell to every other; 99 where no way leads.
function reach(open, n, from) {
  const dist = new Array(n * n).fill(99);
  dist[from] = 0;
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    for (let d = 1; d <= 4; d++) {
      const to = next(n, queue[i], d);
      if (isOpen(open, queue[i], d) && dist[to] > dist[queue[i]] + 1) { dist[to] = dist[queue[i]] + 1; queue.push(to); }
    }
  }
  return dist;
}

export default {
  id: "garden-maze",
  category: "brain",
  verb: "Walk the maze",
  cast: 1,
  sensors: ["tap"],
  length: "medium",
  timeout: "score",
  signals: ["move"],
  player: ["x", "y", "steps", "bumps", "flash", "won"],
  shared: ["clock"],

  setup(rng, { level }) {
    const n = SIDE[level];
    const open = new Array(n * n).fill(0);
    let gate = n * (n - 1);
    let door = 0;
    if (level === 0) {
      // The practice: one path with one corner, three steps long.
      const side = rng.pick([2, 4]);
      const up = rng.int(1, 2);
      if (side === 4) gate += n - 1;
      door = gate;
      for (let i = 0; i < 3; i++) door = link(open, n, door, i < up ? 1 : side);
    } else {
      gate += rng.int(0, n - 1);
      const seen = [gate];
      while (seen.length < n * n) {
        const edges = [];
        for (const cell of seen) for (let d = 1; d <= 4; d++) { const to = next(n, cell, d); if (to >= 0 && !seen.includes(to)) edges.push([cell, d]); }
        const [cell, d] = rng.pick(edges);
        seen.push(link(open, n, cell, d));
      }
      // The door is the square of the top row that is furthest from the gate.
      const far = reach(open, n, gate);
      for (let x = 1; x < n; x++) if (far[x] > far[door]) door = x;
    }
    const dist = reach(open, n, door);
    const path = [];
    for (let cell = gate; cell !== door; cell = next(n, cell, path[path.length - 1])) {
      path.push([1, 2, 3, 4].find((d) => isOpen(open, cell, d) && dist[next(n, cell, d)] < dist[cell]));
    }
    return { level, n, open, gate, door, dist, path, show: SHOW[level], gap: GAP[level], total: level === 0 ? PRACTICE : 900 };
  },

  start(spec, cast) {
    return {
      tick: 0, good: [], bad: [],
      members: Array.from({ length: cast }, () => ({ cell: spec.gate, steps: 0, bumps: 0, best: spec.dist[spec.gate], last: 0, count: 0, face: 0, flash: 0, won: false })),
      n: spec.n,
    };
  },

  step(state, spec, input, tick) {
    state.tick = tick;
    state.good = [];
    state.bad = [];
    state.members.forEach((member, j) => {
      if (member.flash > 0) member.flash -= 1;
      const sent = input[j]?.move || 0;
      if (!sent || sent === member.last) return;
      const count = Math.floor((sent - 1) / 4);
      const ahead = (count - member.count + 63) % 63;
      if (sent > 252 || ahead < 1 || ahead > 2) return;
      member.last = sent;
      member.count = count;
      if (tick < spec.show || member.won) return;
      const d = ((sent - 1) % 4) + 1;
      member.face = d;
      if (!isOpen(spec.open, member.cell, d)) { member.bumps += 1; member.flash = FLASH; state.bad.push(j); return; }
      member.cell = next(spec.n, member.cell, d);
      member.steps += 1;
      member.best = Math.min(member.best, spec.dist[member.cell]);
      if (member.cell === spec.door) { member.won = true; state.good.push(j); }
    });
  },

  publish(state, out) {
    out.shared.clock = Math.min(65535, state.tick);
    state.members.forEach((member, j) => {
      out.player[j].x = member.cell % state.n;
      out.player[j].y = Math.floor(member.cell / state.n);
      out.player[j].steps = Math.min(255, member.steps);
      out.player[j].bumps = Math.min(255, member.bumps);
      // The side of the square that was bumped, while it flashes.
      out.player[j].flash = member.flash > 0 ? member.face : 0;
      out.player[j].won = member.won ? 1 : 0;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => (member.won
      ? 0.7 + Math.max(0, 0.3 - WASTE * (member.steps - spec.path.length + member.bumps))
      : 0.4 * (1 - member.best / spec.dist[spec.gate])));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state, spec) => state.members.every((member) => member.won) || state.tick >= spec.total - 1,

  perfect(spec, tick) {
    const k = Math.floor((tick - spec.show - LEAD) / spec.gap);
    if (k < 0) return { act: 0 };
    const i = Math.min(k, spec.path.length - 1);
    return { act: 0, move: pack(i + 1, spec.path[i]) };
  },
};
