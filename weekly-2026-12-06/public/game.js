export const ARENA = { w: 560, h: 640 };
export const SIZE = 7;
export const READY_TICKS = 60;
export const HARVEST_TICKS = 180;
export const HARVESTS = 5;
export const ROOT_TICKS = 18;
export const BLOOM_CD = 75;
export const LEAD_CD = 105;
export const MOVE_TICKS = 7;
export const TARGET = 200;
const SPAWNS = [8, 40, 12, 36, 3, 45, 21, 27];
export const unpack = (tiles) => Array.from({ length: 49 }, (_, c) => ((tiles[c >> 1] >> ((c % 2) * 4)) & 15) - 1);
export function cross(cell) {
  const x = cell % SIZE, y = Math.floor(cell / SIZE), cells = [cell];
  for (let d = 1; d <= 2; d++) {
    if (x >= d) cells.push(cell - d);
    if (x + d < SIZE) cells.push(cell + d);
    if (y >= d) cells.push(cell - d * SIZE);
    if (y + d < SIZE) cells.push(cell + d * SIZE);
  }
  return cells;
}
const claim = (claims, cell, seat) => { claims[cell] = claims[cell] === -2 || claims[cell] === seat ? seat : -1; };

export class Game {
  constructor(n, opts, rng) {
    this.n = n;
    this.arena = opts.arena;
    this.rng = rng;
    this.scores = Array(n).fill(0);
    this.gone = Array(n).fill(false);
    this.round = 0;
    this.tick = 0;
    this.roundOver = true;
    this.ready = 0;
    this.t = HARVEST_TICKS;
    this.harvest = 0;
    this.lead = -1;
    this.board = Array(49).fill(-1);
    this.p = Array.from({ length: n }, () => ({ cell: 24, root: 0, cd: 0, hurt: 0, gate: 0, axis: false, held: false, land: 0, earned: 0 }));
  }
  startRound() {
    this.round++;
    this.tick = 0;
    this.roundOver = false;
    this.ready = READY_TICKS;
    this.t = HARVEST_TICKS;
    this.harvest = 0;
    this.lead = this.winner(1);
    this.board.fill(-1);
    const offset = this.rng.int(0, 7);
    this.p.forEach((p, i) => {
      Object.assign(p, { cell: SPAWNS[(i + offset) % 8], root: 0, cd: 0, hurt: 0, gate: 0, axis: false, held: false, land: 0, earned: 0 });
      if (!this.gone[i]) this.board[p.cell] = i;
    });
    this.countLand();
  }
  countLand() {
    for (const p of this.p) p.land = 0;
    for (const owner of this.board) if (owner >= 0 && !this.gone[owner]) this.p[owner].land++;
  }
  disconnect(i) {
    this.gone[i] = true;
    this.p[i].root = 0;
    for (let c = 0; c < 49; c++) if (this.board[c] === i) this.board[c] = -1;
    this.countLand();
  }
  step(intents) {
    this.tick++;
    const ev = { moved: [], planted: [], bloomed: [], snipped: [], denied: [], scored: [], beep: false, go: false, bell: false, finished: false };
    if (!this.roundOver) {
      if (this.gone.every(Boolean)) { this.roundOver = true; ev.finished = true; }
      else if (this.ready > 0) {
        ev.beep = this.ready % 20 === 0;
        this.ready--;
        ev.go = this.ready === 0;
        this.p.forEach((p, i) => { p.held = (intents[i]?.bloom || 0) > 0; });
      } else {
        const arrivals = Array(49).fill(0);
        const paint = Array(49).fill(-2);
        const growing = this.p.map(p => p.root > 0);
        for (let i = 0; i < this.n; i++) {
          if (this.gone[i]) continue;
          const p = this.p[i], input = intents[i] || {};
          p.cd = Math.max(0, p.cd - 1);
          p.hurt = Math.max(0, p.hurt - 1);
          p.gate = Math.max(0, p.gate - 1);
          let mx = Math.sign(input.mx || 0), my = Math.sign(input.my || 0);
          if (mx && my) { p.axis = !p.axis; if (p.axis) my = 0; else mx = 0; }
          if (!p.root && p.gate === 0 && (mx || my)) {
            const x = Math.max(0, Math.min(6, p.cell % 7 + mx));
            const y = Math.max(0, Math.min(6, Math.floor(p.cell / 7) + my));
            const dest = y * 7 + x;
            if (dest !== p.cell) {
              p.cell = dest;
              arrivals[dest] |= 1 << i;
              claim(paint, dest, i);
              ev.moved.push(i);
            }
            p.gate = MOVE_TICKS;
          }
          const pressed = (input.bloom || 0) > 0;
          if (pressed && !p.held) {
            if (p.cd === 0 && p.root === 0) { p.root = ROOT_TICKS; ev.planted.push(i); }
            else ev.denied.push(i);
          }
          p.held = pressed;
        }
        for (let c = 0; c < 49; c++) if (paint[c] !== -2) this.board[c] = paint[c];
        const flowers = Array(49).fill(-2);
        for (let i = 0; i < this.n; i++) {
          const p = this.p[i];
          if (this.gone[i] || !p.root) continue;
          if (arrivals[p.cell] & ~(1 << i)) {
            p.root = 0; p.cd = 36; p.hurt = 15; ev.snipped.push(i);
          } else if (growing[i] && --p.root === 0) {
            for (const c of cross(p.cell)) claim(flowers, c, i);
            p.cd = i === this.lead ? LEAD_CD : BLOOM_CD;
            ev.bloomed.push(i);
          }
        }
        for (let c = 0; c < 49; c++) if (flowers[c] !== -2) this.board[c] = flowers[c];
        this.countLand();
        this.t--;
        if (this.t === 0) {
          this.harvest++;
          ev.bell = true;
          const multiplier = this.harvest === HARVESTS ? 2 : 1;
          for (let i = 0; i < this.n; i++) {
            if (this.gone[i] || !this.p[i].land) continue;
            const points = this.p[i].land * multiplier;
            this.scores[i] += points;
            this.p[i].earned += points;
            ev.scored.push(i);
          }
          if (this.harvest === HARVESTS) { this.roundOver = true; ev.finished = true; }
          else this.t = HARVEST_TICKS;
        }
      }
    }
    const tiles = Array(25).fill(0);
    this.board.forEach((owner, c) => { tiles[c >> 1] |= (owner + 1) << ((c % 2) * 4); });
    return {
      k: this.tick, over: this.roundOver, ready: this.ready, t: this.t, harvest: this.harvest, lead: this.lead, tiles,
      cell: this.p.map(p => p.cell), active: this.gone.map(g => !g), root: this.p.map(p => p.root), cd: this.p.map(p => p.cd),
      hurt: this.p.map(p => p.hurt), land: this.p.map(p => p.land), earned: this.p.map(p => p.earned), ...ev,
    };
  }
  winner(target) {
    let best = -1, seat = -1, tie = false;
    for (let i = 0; i < this.n; i++) {
      if (this.gone[i]) continue;
      if (this.scores[i] > best) { best = this.scores[i]; seat = i; tie = false; }
      else if (this.scores[i] === best) tie = true;
    }
    return best >= target && !tie ? seat : -1;
  }
}

export const SNAPSHOT = {
  tickField: "k", interpolate: [],
  fields: {
    k: { type: "uint", bits: 32 }, over: { type: "bool" }, ready: { type: "uint", bits: 8 },
    t: { type: "uint", bits: 8 }, harvest: { type: "uint", bits: 8 }, lead: { type: "int", bits: 8 },
    tiles: { type: "uint", bits: 8, count: 25 },
    cell: { type: "uint", bits: 8, per: "player" }, active: { type: "bool", per: "player" },
    root: { type: "uint", bits: 8, per: "player" }, cd: { type: "uint", bits: 8, per: "player" },
    hurt: { type: "uint", bits: 8, per: "player" }, land: { type: "uint", bits: 8, per: "player" },
    earned: { type: "uint", bits: 16, per: "player" },
    moved: { type: "players" }, planted: { type: "players" }, bloomed: { type: "players" },
    snipped: { type: "players" }, denied: { type: "players" }, scored: { type: "players" },
    beep: { type: "bool" }, go: { type: "bool" }, bell: { type: "bool" }, finished: { type: "bool" },
  },
};
export const INTENT = {
  mx: { min: -1, max: 1, neutral: 0 }, my: { min: -1, max: 1, neutral: 0 }, bloom: { values: [0, 1], neutral: 0 },
};
