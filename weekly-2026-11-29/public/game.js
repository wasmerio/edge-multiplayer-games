export const ARENA = { w: 640, h: 640 };
export const TARGET = 60;
export const READY_TICKS = 60;
export const AIM_TICKS = 210;
export const FLIGHT_TICKS = 30;
export const RESULT_TICKS = 45;
export const ENDS = 4;
export const MAX_CHARGE = 60;
export const AIM_SPEED = 1.2;
export const MAX_ANGLE = 65;
export const PHASE = { READY: 0, AIM: 1, SETTLE: 2, RESULT: 3, DONE: 4 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const quantise = (v) => Math.round(v * 10) / 10;
export const tee = (arena = ARENA) => ({ x: arena.w / 2, y: arena.h * 0.671875 });
export const distanceFor = (charge) => 80 + 6 * charge;
export const multiplier = (end) => end >= 2 ? 2 : 1;
export function landing(angle, charge, wind, arena = ARENA) {
  const start = tee(arena);
  const a = angle * Math.PI / 180;
  return { x: quantise(start.x + Math.sin(a) * distanceFor(charge) + wind), y: quantise(start.y - Math.cos(a) * distanceFor(charge)) };
}
const newPlayer = () => ({ angle: 0, charge: 0, shots: 0, age: FLIGHT_TICKS, x1: 0, y1: 0, x2: 0, y2: 0, holding: false, held: false, lastAim: 0, award: 0, total: 0, closest: false });

export class Game {
  constructor(playerCount, opts, rng) {
    this.n = playerCount;
    this.arena = opts.arena;
    this.rng = rng;
    this.round = 0;
    this.tick = 0;
    this.roundOver = true;
    this.scores = Array(playerCount).fill(0);
    this.gone = Array(playerCount).fill(false);
    this.p = Array.from({ length: playerCount }, newPlayer);
    this.phase = PHASE.DONE;
    this.ready = 0;
    this.end = 0;
    this.t = 0;
    this.tx = this.arena.w / 2;
    this.ty = this.arena.h / 3;
    this.wind = 0;
  }

  startRound() {
    this.round++;
    this.tick = 0;
    this.roundOver = false;
    this.ready = READY_TICKS;
    this.phase = PHASE.READY;
    this.end = 0;
    this.p = Array.from({ length: this.n }, newPlayer);
    this.beginEnd();
  }

  beginEnd() {
    this.t = AIM_TICKS;
    this.tx = this.rng.int(Math.round(this.arena.w * 0.28), Math.round(this.arena.w * 0.72));
    this.ty = this.rng.int(Math.round(this.arena.h * 0.23), Math.round(this.arena.h * 0.39));
    this.wind = this.rng.int(-48, 48);
    for (const p of this.p) {
      const { held, total } = p;
      Object.assign(p, newPlayer(), { held, total });
    }
  }

  disconnect(index) {
    this.gone[index] = true;
    this.p[index].holding = false;
    this.p[index].charge = 0;
    this.p[index].closest = false;
  }

  launch(i, events) {
    const p = this.p[i];
    const at = landing(p.angle, p.charge, this.wind, this.arena);
    p.shots++;
    p[`x${p.shots}`] = at.x;
    p[`y${p.shots}`] = at.y;
    p.age = 0;
    p.holding = false;
    p.charge = 0;
    events.thrown.push(i);
  }

  measure(events) {
    const distances = this.p.map((p, i) => {
      if (this.gone[i] || p.shots === 0) return Infinity;
      let d = Math.hypot(p.x1 - this.tx, p.y1 - this.ty);
      if (p.shots === 2) d = Math.min(d, Math.hypot(p.x2 - this.tx, p.y2 - this.ty));
      return quantise(d);
    });
    const best = Math.min(...distances);
    for (let i = 0; i < this.n; i++) {
      if (this.gone[i]) continue;
      const p = this.p[i], d = distances[i];
      p.closest = d <= 86 && d === best;
      p.award = ((d <= 24 ? 5 : d <= 52 ? 3 : d <= 86 ? 1 : 0) + (p.closest ? 2 : 0)) * multiplier(this.end);
      this.scores[i] += p.award;
      p.total += p.award;
      events[p.award ? "scored" : "missed"].push(i);
    }
  }

  step(intents) {
    this.tick++;
    const e = { turned: [], charged: [], thrown: [], landed: [], scored: [], missed: [], beep: false, go: false, opened: false, warning: false, measured: false, finished: false };
    if (!this.roundOver) {
      for (let i = 0; i < this.n; i++) {
        const p = this.p[i];
        if (this.gone[i]) continue;
        const pressed = (intents[i]?.bowl || 0) > 0;
        const aim = clamp(intents[i]?.aim || 0, -1, 1);
        if (p.shots && p.age < FLIGHT_TICKS) {
          p.age++;
          if (p.age === FLIGHT_TICKS) e.landed.push(i);
        }
        if (this.phase === PHASE.AIM && p.shots < 2 && p.age === FLIGHT_TICKS) {
          p.angle = quantise(clamp(p.angle + aim * AIM_SPEED, -MAX_ANGLE, MAX_ANGLE));
          if (aim !== 0 && Math.sign(aim) !== p.lastAim) e.turned.push(i);
          if (pressed && !p.held) { p.holding = true; e.charged.push(i); }
          if (p.holding) {
            if (pressed) p.charge = Math.min(MAX_CHARGE, p.charge + 1);
            else this.launch(i, e);
          }
        }
        p.held = pressed;
        p.lastAim = Math.sign(aim);
      }
      if (this.phase === PHASE.READY) {
        e.beep = this.ready % 30 === 0;
        this.ready--;
        if (this.ready === 0) { this.phase = PHASE.AIM; e.go = true; }
      } else if (this.phase === PHASE.AIM) {
        this.t--;
        e.warning = this.t > 0 && this.t <= 60 && this.t % 15 === 0;
        if (this.t === 0) {
          for (let i = 0; i < this.n; i++) if (!this.gone[i] && this.p[i].holding) this.launch(i, e);
          this.phase = PHASE.SETTLE;
          this.t = FLIGHT_TICKS;
        }
      } else if (this.phase === PHASE.SETTLE) {
        if (--this.t === 0) {
          this.measure(e);
          e.measured = true;
          this.phase = PHASE.RESULT;
          this.t = RESULT_TICKS;
        }
      } else if (this.phase === PHASE.RESULT && --this.t === 0) {
        if (this.end + 1 === ENDS) {
          this.roundOver = true;
          this.phase = PHASE.DONE;
          e.finished = true;
        } else {
          this.end++;
          this.beginEnd();
          this.phase = PHASE.AIM;
          e.opened = true;
        }
      }
    }
    const snap = { k: this.tick, over: this.roundOver, phase: this.phase, ready: this.ready, end: this.end, t: this.t, tx: this.tx, ty: this.ty, wind: this.wind, active: this.gone.map((v) => !v), ...e };
    for (const field of ["angle", "charge", "shots", "age", "x1", "y1", "x2", "y2", "holding", "closest", "award", "total"]) snap[field] = this.p.map((p) => p[field]);
    return snap;
  }

  winner(target) {
    let best = -1, seat = -1, tied = false;
    for (let i = 0; i < this.n; i++) {
      if (this.gone[i]) continue;
      if (this.scores[i] > best) { best = this.scores[i]; seat = i; tied = false; }
      else if (this.scores[i] === best) tied = true;
    }
    return best >= target && !tied ? seat : -1;
  }
}

const u8 = { type: "uint", bits: 8 };
const per8 = { ...u8, per: "player" };
const position = { type: "fixed", scale: 10, bits: 16 };
const perPosition = { ...position, per: "player" };
const flag = { type: "bool" };
const perFlag = { ...flag, per: "player" };
const event = { type: "players" };
export const SNAPSHOT = {
  tickField: "k",
  interpolate: ["angle"],
  fields: {
    k: { type: "uint", bits: 32 }, over: flag, phase: u8, ready: u8, end: u8,
    t: { type: "uint", bits: 16 }, tx: position, ty: position, wind: { type: "int", bits: 8 },
    angle: perPosition, charge: per8, shots: per8, age: per8,
    x1: perPosition, y1: perPosition, x2: perPosition, y2: perPosition,
    active: perFlag, holding: perFlag, closest: perFlag, award: per8, total: per8,
    turned: event, charged: event, thrown: event, landed: event, scored: event, missed: event,
    beep: flag, go: flag, opened: flag, warning: flag, measured: flag, finished: flag,
  },
};
export const INTENT = {
  aim: { min: -1, max: 1, neutral: 0 },
  bowl: { values: [0, 1], neutral: 0 },
};
