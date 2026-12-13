export const ARENA = { w: 640, h: 600 };
export const READY_TICKS = 45;
export const WORK_TICKS = 360;
export const REVEAL_TICKS = 45;
export const REPAIRS = 3;
export const TARGET = 30;
export const REPEAT_TICKS = 7;
export const VALUES = [3, 5, 7];
export const PHASE = { READY: 0, WORK: 1, REVEAL: 2, DONE: 3 };
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

export const rotation = (packed, cell) => (packed >>> (cell * 2)) & 3;
export const setRotation = (packed, cell, value) => (packed & ~(3 << (cell * 2))) | ((value & 3) << (cell * 2));
export function ports(types, packed, cell) {
  const base = types & (1 << cell) ? 3 : 5;
  const r = rotation(packed, cell);
  return ((base << r) | (base >>> (4 - r))) & 15;
}
export function neighbour(cell, direction) {
  const x = cell % 3 + DX[direction], y = Math.floor(cell / 3) + DY[direction];
  return x < 0 || x > 2 || y < 0 || y > 2 ? -1 : y * 3 + x;
}
export function water(types, packed, inlet, outlet) {
  const start = inlet * 3;
  if (!(ports(types, packed, start) & 8)) return { wet: 0, connected: false };
  let wet = 1 << start;
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const cell = queue[q], mask = ports(types, packed, cell);
    for (let d = 0; d < 4; d++) {
      const next = neighbour(cell, d);
      if (next < 0 || (wet & (1 << next)) || !(mask & (1 << d))) continue;
      if (ports(types, packed, next) & (1 << ((d + 2) % 4))) { wet |= 1 << next; queue.push(next); }
    }
  }
  const end = outlet * 3 + 2;
  return { wet, connected: !!((wet & (1 << end)) && (ports(types, packed, end) & 2)) };
}

export function routes(inlet, outlet) {
  const result = [], end = outlet * 3 + 2;
  function visit(path, seen) {
    const cell = path[path.length - 1];
    if (cell === end) { result.push(path); return; }
    for (let d = 0; d < 4; d++) {
      const next = neighbour(cell, d);
      if (next >= 0 && !(seen & (1 << next))) visit([...path, next], seen | (1 << next));
    }
  }
  visit([inlet * 3], 1 << (inlet * 3));
  return result;
}
const direction = (from, to) => to === from - 3 ? 0 : to === from + 1 ? 1 : to === from + 3 ? 2 : 3;
function required(path, j) {
  const a = j === 0 ? 3 : direction(path[j], path[j - 1]);
  const b = j === path.length - 1 ? 1 : direction(path[j], path[j + 1]);
  return (1 << a) | (1 << b);
}

// Enumerate simple routes, choosing the one that needs fewest clockwise turns.
export function planRoute(types, inlet, outlet, packed = 0) {
  let best = null;
  for (const path of routes(inlet, outlet)) {
    let rot = packed, cost = 0, valid = true;
    for (let j = 0; j < path.length; j++) {
      const cell = path[j], mask = required(path, j), current = rotation(packed, cell);
      let turns = 0;
      while (turns < 4 && ports(types, setRotation(packed, cell, current + turns), cell) !== mask) turns++;
      if (turns === 4) { valid = false; break; }
      cost += turns;
      rot = setRotation(rot, cell, current + turns);
    }
    if (valid && (!best || cost < best.cost)) best = { rot, path, cost };
  }
  return best;
}

export class Game {
  constructor(playerCount, opts, rng) {
    this.n = playerCount;
    this.arena = opts.arena;
    this.rng = rng;
    this.scores = Array(playerCount).fill(0);
    this.gone = Array(playerCount).fill(false);
    this.round = 0;
    this.tick = 0;
    this.roundOver = true;
    this.p = Array.from({ length: playerCount }, () => this.player());
    this.phase = PHASE.DONE;
    this.ready = 0;
    this.t = 0;
    this.repair = 0;
    this.types = 0;
    this.inlet = 0;
    this.outlet = 0;
    this.first = false;
  }
  player() { return { rot: 0, cursor: 0, wet: 0, done: false, award: 0, solved: 0, earned: 0, flash: 0, held: false, dir: 0, repeat: 0 }; }
  startRound() {
    this.round++;
    this.tick = 0;
    this.roundOver = false;
    this.phase = PHASE.READY;
    this.ready = READY_TICKS;
    this.repair = 0;
    this.p = this.p.map(() => this.player());
    this.makeBoard();
  }
  makeBoard() {
    this.inlet = this.rng.int(0, 2);
    this.outlet = this.rng.int(0, 2);
    const path = this.rng.pick(routes(this.inlet, this.outlet).filter((p) => p.length >= 5));
    this.types = this.rng.int(0, 511);
    for (let j = 0; j < path.length; j++) {
      const mask = required(path, j), straight = mask === 5 || mask === 10;
      if (straight) this.types &= ~(1 << path[j]);
      else this.types |= 1 << path[j];
    }
    let rot = 0;
    for (let c = 0; c < 9; c++) rot = setRotation(rot, c, this.rng.int(0, 3));
    // Start dry: no accidental idle solution, and the source is easy to find.
    const start = this.inlet * 3;
    while (ports(this.types, rot, start) & 8) rot = setRotation(rot, start, rotation(rot, start) + 1);
    this.t = WORK_TICKS;
    this.first = false;
    this.p.forEach((p) => Object.assign(p, { rot, cursor: start, wet: 0, done: false, award: 0, flash: 0, repeat: 0, dir: 0 }));
  }
  disconnect(index) { this.gone[index] = true; }
  step(intents) {
    this.tick++;
    const moved = [], turned = [], linked = [];
    let beep = false, go = false, newBoard = false, warning = false, closed = false, end = false;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i], input = intents[i] || {};
      const press = (input.turn || 0) > 0;
      const mx = Math.sign(input.mx || 0), my = Math.sign(input.my || 0);
      const dir = mx ? (mx > 0 ? 2 : 4) : my ? (my > 0 ? 3 : 1) : 0;
      if (p.flash > 0) p.flash--;
      if (!this.roundOver && this.phase === PHASE.WORK && !this.gone[i] && !p.done) {
        if (p.repeat > 0) p.repeat--;
        if (dir && (dir !== p.dir || p.repeat === 0)) {
          const next = neighbour(p.cursor, dir - 1);
          if (next >= 0) { p.cursor = next; moved.push(i); }
          p.repeat = REPEAT_TICKS;
        }
        if (press && !p.held) {
          p.rot = setRotation(p.rot, p.cursor, rotation(p.rot, p.cursor) + 1);
          p.flash = 6;
          turned.push(i);
        }
        const flow = water(this.types, p.rot, this.inlet, this.outlet);
        p.wet = flow.wet;
        if (flow.connected) linked.push(i);
      }
      p.held = press;
      p.dir = dir;
    }
    if (!this.roundOver) {
      if (this.phase === PHASE.READY) {
        beep = this.ready % 15 === 0;
        this.ready--;
        if (this.ready === 0) { this.phase = PHASE.WORK; go = true; }
      } else if (this.phase === PHASE.WORK) {
        for (const i of linked) {
          const p = this.p[i];
          p.done = true;
          p.solved++;
          p.award = VALUES[this.repair] + (this.first ? 0 : 2);
          this.scores[i] += p.award;
          p.earned += p.award;
        }
        if (linked.length) this.first = true;
        warning = this.t <= 90 && this.t % 30 === 0;
        if (--this.t === 0) { this.phase = PHASE.REVEAL; this.t = REVEAL_TICKS; closed = true; }
      } else if (this.phase === PHASE.REVEAL && --this.t === 0) {
        if (this.repair + 1 === REPAIRS) { this.phase = PHASE.DONE; this.roundOver = true; end = true; }
        else { this.repair++; this.makeBoard(); this.phase = PHASE.WORK; newBoard = true; }
      }
    }
    return {
      k: this.tick, over: this.roundOver, phase: this.phase, repair: this.repair, ready: this.ready, t: this.t,
      types: this.types, inlet: this.inlet, outlet: this.outlet, first: this.first,
      rot: this.p.map((p) => p.rot), cursor: this.p.map((p) => p.cursor), wet: this.p.map((p) => p.wet),
      done: this.p.map((p) => p.done), active: this.gone.map((g) => !g), award: this.p.map((p) => p.award),
      solved: this.p.map((p) => p.solved), earned: this.p.map((p) => p.earned), flash: this.p.map((p) => p.flash),
      moved, turned, linked, beep, go, newBoard, warning, closed, end,
    };
  }
  winner(target) {
    const seats = this.scores.map((_, i) => i).filter((i) => !this.gone[i]);
    const best = Math.max(-1, ...seats.map((i) => this.scores[i]));
    const winners = seats.filter((i) => this.scores[i] === best);
    return best >= target && winners.length === 1 ? winners[0] : -1;
  }
}

export const SNAPSHOT = {
  tickField: "k", interpolate: [],
  fields: {
    k: { type: "uint", bits: 32 }, over: { type: "bool" },
    phase: { type: "uint", bits: 8 }, repair: { type: "uint", bits: 8 }, ready: { type: "uint", bits: 8 },
    t: { type: "uint", bits: 16 }, types: { type: "uint", bits: 16 },
    inlet: { type: "uint", bits: 8 }, outlet: { type: "uint", bits: 8 }, first: { type: "bool" },
    rot: { type: "uint", bits: 32, per: "player" }, cursor: { type: "uint", bits: 8, per: "player" },
    wet: { type: "uint", bits: 16, per: "player" }, done: { type: "bool", per: "player" }, active: { type: "bool", per: "player" },
    award: { type: "uint", bits: 8, per: "player" }, solved: { type: "uint", bits: 8, per: "player" },
    earned: { type: "uint", bits: 8, per: "player" }, flash: { type: "uint", bits: 8, per: "player" },
    moved: { type: "players" }, turned: { type: "players" }, linked: { type: "players" },
    beep: { type: "bool" }, go: { type: "bool" }, newBoard: { type: "bool" }, warning: { type: "bool" }, closed: { type: "bool" }, end: { type: "bool" },
  },
};
export const INTENT = {
  mx: { min: -1, max: 1, neutral: 0 },
  my: { min: -1, max: 1, neutral: 0 },
  turn: { values: [0, 1], neutral: 0 },
};
