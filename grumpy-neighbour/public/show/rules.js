// The show: one phase machine around every challenge. Meet once, then walk, knock, pick, trial, brief, play, verdict.
// Pure and deterministic; it runs on the host inside the engine's tick.
import { REGISTRY } from "../challenges/index.js";
import { PLAYER_MAX, SHARED_MAX, SIGNAL_MAX, SLOTS, kitOf, ticksOf } from "../challenges/contract.js";
import { stream } from "../kit/rng.js";
import { HOUSES, MAX_STREETS, MOOD, challengeFor, levelFor, newJourney, sanitize, verdict } from "../world/journey.js";
import { STREET, gateX, gatherSpot, spots, startSpot, walk } from "../world/street.js";

export const TICK_HZ = 30;
export const PHASE = { MEET: 0, WALK: 1, KNOCK: 2, PICK: 3, TRIAL: 4, BRIEF: 5, PLAY: 6, VERDICT: 7, DONE: 8 };
// A cast member's role is CAST plus their place in the cast, so a view knows the order.
export const ROLE = { WALK: 0, SUPPORT: 2, GONE: 3, CAST: 8 };
export const TICKS = { meet: 2700, gather: 240, knock: 180, pick: 240, hold: 30, trial: 750, ready: 600, cue: 24, again: 45, brief: 120, verdict: 120 };
export const FAST_TICKS = { meet: 300, gather: 15, knock: 60, pick: 120, hold: 20, trial: 450, ready: 240, cue: 15, again: 30, brief: 100, verdict: 75 };
// The trial is the challenge at level 0: it does not count, and it repeats until the cast gets this far.
export const TRIAL_LEVEL = 0;
export const TRIAL_PASS = 0.6;
export const BEAT = 30;
export const SUPPORT = { tolerance: 5, step: 0.01, cap: 0.1, cheer: 5 };
export const CHEER = [0, 2, 10, 20];
export const NO_CHALLENGE = 255;

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const whole = (value, hi) => clamp(Math.round(Number(value) || 0), 0, hi);

// The instance of a challenge at one house. The host and every view build it the same way.
export const specFor = (def, seed, street, house, level, cast) => def.setup(stream(seed, `house:${street}:${house}:spec`), { level, cast });

export class Show {
  constructor(playerCount, opts, rng, registry = REGISTRY) {
    this.n = playerCount;
    this.rng = rng;
    this.registry = registry;
    this.kits = registry.map(kitOf);
    const lab = opts?.lab;
    this.lab = lab ? { order: lab.ids.map((id) => registry.findIndex((def) => def.id === id)).filter((index) => index >= 0), level: lab.level } : null;
    if (this.lab && !this.lab.order.length) this.lab = null;
    this.ticks = lab?.fast ? FAST_TICKS : TICKS;
    this.journey = sanitize(opts?.journey) ?? newJourney(Math.floor(rng.next() * 4294967296));
    this.scores = new Array(playerCount).fill(0);
    this.round = 0;
    this.tick = 0;
    this.roundOver = true;
    this.gone = new Array(playerCount).fill(false);
    this.kit = new Array(playerCount).fill(0);
    // Which challenges each seat has already played: a cast that knows the challenge skips the trial.
    const learned = Array.isArray(opts?.learned) && opts.learned.length === playerCount ? opts.learned : [];
    this.learned = Array.from({ length: playerCount }, (_, i) => new Set(Array.isArray(learned[i]) ? learned[i] : []));
    // Who has been through the meeting: the rules, the microphone and the camera. Asked once per room.
    const met = Array.isArray(opts?.met) && opts.met.length === playerCount ? opts.met : [];
    this.met = Array.from({ length: playerCount }, (_, i) => met[i] === true);
    this.held = new Array(playerCount).fill(false);
    this.p = Array.from({ length: playerCount }, (_, i) => startSpot(i, playerCount));
    this.street = this.journey.street;
    this.resetStreet();
    this.phase = PHASE.DONE;
  }

  resetStreet() {
    this.house = 0;
    this.hc = new Array(HOUSES).fill(NO_CHALLENGE);
    this.hl = new Array(HOUSES).fill(0);
    this.hm = new Array(HOUSES).fill(MOOD.NONE);
    this.rest = new Array(this.n).fill(false);
    this.jingles = new Array(this.n).fill(0);
    this.clearHouse();
  }

  clearHouse() {
    this.cur = null;
    this.cast = [];
    this.run = null;
    this.t = 0;
    this.aux = 0;
    this.cheer = 0;
    this.gathering = false;
    this.wait = 0;
    this.ready = new Array(this.n).fill(false);
    this.g = new Array(SLOTS.shared).fill(0);
    this.ps = Array.from({ length: this.n }, () => new Array(SLOTS.player).fill(0));
    this.onSpot = new Array(this.n).fill(-1);
  }

  startRound() {
    this.round += 1;
    this.tick = 0;
    this.roundOver = false;
    this.street = Math.min(this.journey.street, MAX_STREETS - 1);
    this.p = this.p.map((_, i) => startSpot(i, this.n));
    this.resetStreet();
    if (this.lab || this.active().every((i) => this.met[i])) this.enterWalk();
    else { this.phase = PHASE.MEET; this.t = this.ticks.meet; }
  }

  active() {
    const seats = [];
    for (let i = 0; i < this.n; i++) if (!this.gone[i]) seats.push(i);
    return seats;
  }

  enterWalk() {
    this.clearHouse();
    this.phase = PHASE.WALK;
    // The lab has no walk: everyone starts at the gate.
    if (this.lab) for (const i of this.active()) this.p[i] = gatherSpot(this.house, i);
  }

  disconnect(index) {
    this.gone[index] = true;
  }

  step(intents) {
    this.ev = { good: [], bad: [], beat: false, pulse: false, beep: false, go: false, ding: false, won: false, lost: false, wow: false };
    if (!this.roundOver) {
      this.tick += 1;
      const input = this.read(intents);
      if (this.phase === PHASE.MEET) this.meetPhase(input);
      else if (this.phase === PHASE.WALK) this.walkPhase(input);
      else if (this.phase === PHASE.KNOCK) this.knockPhase(input);
      else if (this.phase === PHASE.PICK) this.pickPhase(input);
      else if (this.phase === PHASE.TRIAL) this.trialPhase(input);
      else if (this.phase === PHASE.BRIEF) this.briefPhase();
      else if (this.phase === PHASE.PLAY) this.playPhase(input);
      else if (this.phase === PHASE.VERDICT) this.verdictPhase(input);
    }
    return this.snapshot();
  }

  // A seat that has sent nothing yet holds 0, and so does one that left.
  read(intents) {
    const input = [];
    for (let i = 0; i < this.n; i++) {
      const intent = intents[i] || {};
      const act = (intent.act || 0) > 0;
      const signals = [];
      for (let k = 0; k < SLOTS.signals; k++) signals.push(whole(intent[`s${k}`], SIGNAL_MAX));
      if (intents[i]) this.kit[i] = whole(intent.kit, 7);
      input.push({ mx: clamp(intent.mx || 0, -1, 1), my: clamp(intent.my || 0, -1, 1), act, tap: act && !this.held[i], ready: (intent.ready || 0) > 0, signals });
      this.held[i] = act;
    }
    return input;
  }

  move(input, lo, hi) {
    for (const i of this.active()) walk(this.p[i], input[i].mx, input[i].my, lo, hi);
  }

  // Before the first street the party waits until everyone has said they are ready, for a while.
  meetPhase(input) {
    this.move(input, 40, STREET.start + 420);
    const seats = this.active();
    for (const i of seats) {
      if (!this.ready[i] && input[i].ready) { this.ready[i] = true; this.ev.good.push(i); }
    }
    if (seats.length && seats.every((i) => this.ready[i])) this.t = Math.min(this.t, this.ticks.cue);
    if (--this.t > 0) return;
    for (const i of seats) this.met[i] = true;
    this.ev.go = true;
    this.enterWalk();
  }

  // Who can play this challenge: the seats whose device has what it needs. The lab asks for nothing.
  able(index) {
    const seats = this.active();
    const need = this.kits[index];
    const able = this.lab ? seats : seats.filter((i) => (this.kit[i] & need) === need);
    return able.length ? able : seats;
  }

  walkPhase(input) {
    const gate = gateX(this.house);
    this.move(input, 40, gate + STREET.beyond);
    const seats = this.active();
    if (!seats.length) return;
    const near = seats.filter((i) => Math.abs(this.p[i].x - gate) <= STREET.zone);
    // Whoever stands at the door rings the bell with the button, and the bell brings everyone along.
    const rung = seats.some((i) => input[i].tap && Math.abs(this.p[i].x - gate) <= STREET.door);
    if (rung || this.lab) { this.ring(); return; }
    // A party that stands at the gate and does not ring is not left waiting: the bell rings by itself.
    if (near.length === seats.length) {
      if (!this.gathering) { this.gathering = true; this.t = this.ticks.gather; }
      else if (--this.t <= 0) this.ring();
    } else {
      this.gathering = false;
      this.t = 0;
    }
  }

  ring() {
    const seats = this.active();
    // The party lines up in front of the house, clear of the mats: stepping up is a choice, also for whoever rang.
    for (const i of seats) this.p[i] = gatherSpot(this.house, i);
    const partyKit = seats.reduce((mask, i) => mask | this.kit[i], 0);
    const index = this.lab
      ? this.lab.order[this.house % this.lab.order.length]
      : challengeFor(this.journey, this.kits, partyKit);
    const def = this.registry[index];
    const level = clamp(this.lab?.level || levelFor(this.journey, this.street), 1, 3);
    const fin = this.house === HOUSES - 1;
    const able = this.able(index);
    const castSize = def.cast === "all" || (fin && def.scales) ? able.length : Math.min(def.cast, able.length);
    this.cur = {
      index, def, level, fin, castSize, able,
      spec: specFor(def, this.journey.seed, this.street, this.house, level, castSize),
      trial: specFor(def, this.journey.seed, this.street, this.house, TRIAL_LEVEL, castSize),
      limit: ticksOf(def, TICK_HZ),
    };
    this.hc[this.house] = index;
    this.hl[this.house] = level;
    this.ev.ding = true;
    this.gathering = false;
    this.phase = PHASE.KNOCK;
    this.t = this.ticks.knock;
  }

  nearGate(input) {
    const gate = gateX(this.house);
    this.move(input, gate - STREET.zone - 40, gate + STREET.beyond);
  }

  knockPhase(input) {
    this.nearGate(input);
    if (--this.t > 0) return;
    const seats = this.cur.able.filter((i) => !this.gone[i]);
    if (this.cur.castSize >= seats.length) { this.lock(seats.length ? seats : this.active()); return; }
    this.phase = PHASE.PICK;
    this.t = this.ticks.pick;
    this.hold = 0;
  }

  // Who may step up: those with the kit; whoever performed at the last house rests, unless too few are left.
  candidates() {
    const seats = this.cur.able.filter((i) => !this.gone[i]);
    const fresh = seats.filter((i) => !this.rest[i]);
    return fresh.length >= this.cur.castSize ? fresh : seats;
  }

  pickPhase(input) {
    this.nearGate(input);
    const places = spots(this.house, this.cur.castSize);
    const free = new Set(this.candidates());
    const nearest = (place, within) => {
      let best = -1;
      let bestD = within;
      for (const i of free) {
        const d = Math.hypot(this.p[i].x - place.x, this.p[i].y - place.y);
        if (d < bestD) { best = i; bestD = d; }
      }
      if (best >= 0) free.delete(best);
      return best;
    };
    const taken = places.map((place) => nearest(place, STREET.reach));
    this.onSpot = this.onSpot.map((_, i) => taken.indexOf(i));
    this.hold = taken.every((seat) => seat >= 0) ? this.hold + 1 : 0;
    this.aux = Math.round((255 * Math.min(this.hold, this.ticks.hold)) / this.ticks.hold);
    this.t -= 1;
    if (this.hold < this.ticks.hold && this.t > 0) return;
    // Time is up: the nearest of those left fill the empty spots.
    const cast = places.map((place, j) => (taken[j] >= 0 ? taken[j] : nearest(place, Infinity))).filter((seat) => seat >= 0);
    this.lock(cast);
  }

  lock(cast) {
    this.cast = cast;
    const places = spots(this.house, cast.length);
    cast.forEach((seat, j) => { this.p[seat] = { ...places[j] }; });
    this.onSpot = this.onSpot.map(() => -1);
    this.aux = 0;
    if (cast.every((seat) => this.learned[seat].has(this.cur.index))) { this.enterBrief(); return; }
    this.run = this.cur.def.start(this.cur.trial, cast.length);
    this.ct = 0;
    this.wait = this.ticks.ready;
    this.ready.fill(false);
    this.phase = PHASE.TRIAL;
    this.t = this.ticks.trial;
  }

  enterBrief() {
    for (const seat of this.cast) this.learned[seat].add(this.cur.index);
    this.run = null;
    this.ct = 0;
    this.aux = 0;
    this.cheer = 0;
    this.g.fill(0);
    for (const row of this.ps) row.fill(0);
    this.phase = PHASE.BRIEF;
    this.t = this.ticks.brief;
  }

  // What the cast sends, by the names the challenge gave its signals.
  members(def, input) {
    return this.cast.map((seat) => {
      if (this.gone[seat]) return { act: false, tap: false };
      const named = { act: input[seat].act, tap: input[seat].tap };
      def.signals.forEach((name, k) => { named[name] = input[seat].signals[k]; });
      return named;
    });
  }

  // The practice round: the same rules on the easiest instance, again and again until the cast has it.
  trialPhase(input) {
    const { def, trial } = this.cur;
    const here = this.cast.filter((seat) => !this.gone[seat]);
    if (!here.length) { this.enterBrief(); return; }
    if (this.wait > 0) {
      this.wait -= 1;
      // A later try opens with a moment to look at the board, on the trial's clock.
      if (this.aux > 0) { this.t -= 1; if (this.t <= 0) this.enterBrief(); return; }
      // The first try waits for the cast: the time to read is theirs, and the clock stands still.
      for (const seat of here) {
        if (!this.ready[seat] && input[seat].tap) { this.ready[seat] = true; this.ev.good.push(seat); }
      }
      if (this.wait > this.ticks.cue && here.every((seat) => this.ready[seat])) this.wait = this.ticks.cue;
      return;
    }
    this.t -= 1;
    def.step(this.run, trial, this.members(def, input), this.ct);
    this.publish(def);
    const score = clamp(Number(def.score(this.run, trial)) || 0, 0, 1);
    this.cheer = Math.round(score * 255);
    this.ct += 1;
    const ended = def.done(this.run, trial) === true || this.ct >= this.cur.limit;
    if (this.t <= 0 || (ended && score >= TRIAL_PASS)) { this.enterBrief(); return; }
    if (!ended) return;
    this.run = def.start(trial, this.cast.length);
    this.ct = 0;
    this.wait = this.ticks.again;
    this.aux = Math.min(255, this.aux + 1);
  }

  briefPhase() {
    this.t -= 1;
    if (this.t > 0) { this.ev.beep = this.t === 90 || this.t === 60 || this.t === 30; return; }
    this.cast = this.cast.filter((seat) => !this.gone[seat]);
    if (!this.cast.length) this.cast = this.active();
    if (!this.cast.length) { this.enterVerdict(0); return; }
    this.run = this.cur.def.start(this.cur.spec, this.cast.length);
    this.ct = 0;
    this.bonus = 0;
    this.pulsed = new Array(this.n).fill(-1);
    this.ev.go = true;
    this.phase = PHASE.PLAY;
    this.t = this.cur.limit;
  }

  playPhase(input) {
    const { def, spec } = this.cur;
    def.step(this.run, spec, this.members(def, input), this.ct);
    this.publish(def);
    this.support(input);
    const score = clamp((Number(def.score(this.run, spec)) || 0) + this.bonus, 0, 1);
    this.cheer = Math.round(score * 255);
    this.ct += 1;
    this.t -= 1;
    const finished = def.done(this.run, spec) === true;
    if (!finished && this.t > 0 && this.cast.some((seat) => !this.gone[seat])) return;
    this.enterVerdict(!finished && def.timeout === "fail" ? 0 : score);
  }

  publish(def) {
    const push = (list) => (j) => { const seat = this.cast[j]; if (seat !== undefined && !list.includes(seat)) list.push(seat); };
    const out = {
      shared: {}, player: this.cast.map(() => ({})),
      good: push(this.ev.good), bad: push(this.ev.bad), beat: () => { this.ev.beat = true; },
    };
    def.publish(this.run, out);
    def.shared.forEach((name, k) => { this.g[k] = whole(out.shared[name], SHARED_MAX); });
    this.cast.forEach((seat, j) => def.player.forEach((name, k) => { this.ps[seat][k] = whole(out.player[j][name], PLAYER_MAX); }));
  }

  // Everyone outside the cast may jingle on the pulse: a small bonus, and a little cheer of their own.
  support(input) {
    const pulse = Math.round(this.ct / BEAT);
    this.ev.pulse = this.ct % BEAT === 0;
    if (this.cast.length >= this.active().length) return;
    for (const i of this.active()) {
      if (this.cast.includes(i) || !input[i].tap) continue;
      if (Math.abs(this.ct - pulse * BEAT) > SUPPORT.tolerance || this.pulsed[i] === pulse) continue;
      this.pulsed[i] = pulse;
      if (!this.ev.good.includes(i)) this.ev.good.push(i);
      this.bonus = Math.min(SUPPORT.cap, this.bonus + SUPPORT.step);
      if (this.jingles[i] < SUPPORT.cheer) { this.jingles[i] += 1; this.scores[i] += 1; }
    }
  }

  enterVerdict(score) {
    const mood = verdict(score);
    this.cheer = Math.round(score * 255);
    this.hm[this.house] = mood;
    this.journey.houses[this.street * HOUSES + this.house] = { c: this.cur.index, l: this.cur.level, m: mood };
    for (const seat of this.cast) if (!this.gone[seat]) this.scores[seat] += CHEER[mood];
    if (mood === MOOD.GRUMPY) this.ev.lost = true;
    else if (mood === MOOD.HAPPY) this.ev.won = true;
    else this.ev.wow = true;
    const everyone = this.cast.length >= this.active().length;
    this.rest = this.rest.map((_, i) => !everyone && this.cast.includes(i));
    this.jingles = this.jingles.map(() => 0);
    this.phase = PHASE.VERDICT;
    this.t = this.ticks.verdict;
  }

  verdictPhase(input) {
    this.move(input, 40, gateX(this.house) + STREET.beyond);
    if (--this.t > 0) return;
    this.house += 1;
    if (this.house < HOUSES) { this.enterWalk(); return; }
    this.house = HOUSES - 1;
    this.journey.street = Math.min(this.street + 1, MAX_STREETS - 1);
    this.phase = PHASE.DONE;
    this.t = 0;
    this.roundOver = true;
  }

  roleOf(i) {
    if (this.gone[i]) return ROLE.GONE;
    if (this.phase === PHASE.PICK) return this.onSpot[i] >= 0 ? ROLE.CAST + this.onSpot[i] : ROLE.WALK;
    if (this.phase < PHASE.TRIAL || this.phase === PHASE.DONE) return ROLE.WALK;
    const place = this.cast.indexOf(i);
    return place >= 0 ? ROLE.CAST + place : ROLE.SUPPORT;
  }

  // Earlier streets ride along one house at a time, so any peer can rebuild the whole record.
  carousel() {
    const before = this.street * HOUSES;
    if (!before) return { ji: NO_CHALLENGE, jc: 0, jm: 0 };
    const index = Math.floor(this.tick / 4) % before;
    const h = this.journey.houses[index] ?? { c: 0, l: 1, m: MOOD.NONE };
    return { ji: index, jc: h.c, jm: (h.l << 2) | h.m };
  }

  snapshot() {
    const ev = this.ev;
    const slot = (k) => this.ps.map((row) => row[k]);
    return {
      k: this.tick,
      over: this.roundOver,
      ph: this.phase,
      t: clamp(this.t, 0, 65535),
      aux: this.aux,
      ct: this.run ? this.ct : 0,
      hold: this.phase === PHASE.TRIAL && this.wait > 0,
      seed: this.journey.seed,
      street: this.street,
      house: this.house,
      ch: this.cur ? this.cur.index : NO_CHALLENGE,
      lvl: this.cur ? this.cur.level : 0,
      cn: this.cur ? this.cur.castSize : 0,
      fin: this.cur ? this.cur.fin : false,
      cheer: this.cheer,
      hc: [...this.hc],
      hm: this.hm.map((mood, i) => (this.hl[i] << 2) | mood),
      ...this.carousel(),
      g: [...this.g],
      x: this.p.map((me) => Math.round(me.x * 4) / 4),
      y: this.p.map((me) => Math.round(me.y * 4) / 4),
      role: this.p.map((_, i) => this.roleOf(i)),
      kit: [...this.kit],
      rest: [...this.rest],
      ready: [...this.ready],
      p0: slot(0), p1: slot(1), p2: slot(2), p3: slot(3), p4: slot(4), p5: slot(5),
      good: ev?.good ?? [], bad: ev?.bad ?? [],
      beat: ev?.beat ?? false, pulse: ev?.pulse ?? false, beep: ev?.beep ?? false, go: ev?.go ?? false,
      ding: ev?.ding ?? false, won: ev?.won ?? false, lost: ev?.lost ?? false, wow: ev?.wow ?? false,
    };
  }

  // The street ends with a star caroller, so the engine starts a new match and seats everyone connected.
  winner() {
    if (!this.roundOver) return -1;
    let best = -1;
    for (let i = 0; i < this.n; i++) if (!this.gone[i] && (best < 0 || this.scores[i] > this.scores[best])) best = i;
    return Math.max(0, best);
  }
}

export const SNAPSHOT = {
  tickField: "k",
  interpolate: ["x", "y"],
  fields: {
    k: { type: "uint", bits: 32 },
    over: { type: "bool" },
    ph: { type: "uint", bits: 8 },
    t: { type: "uint", bits: 16 },
    aux: { type: "uint", bits: 8 },
    ct: { type: "uint", bits: 16 },
    hold: { type: "bool" },
    seed: { type: "uint", bits: 32 },
    street: { type: "uint", bits: 8 },
    house: { type: "uint", bits: 8 },
    ch: { type: "uint", bits: 8 },
    lvl: { type: "uint", bits: 8 },
    cn: { type: "uint", bits: 8 },
    fin: { type: "bool" },
    cheer: { type: "uint", bits: 8 },
    hc: { type: "uint", bits: 8, count: HOUSES },
    hm: { type: "uint", bits: 8, count: HOUSES },
    ji: { type: "uint", bits: 8 },
    jc: { type: "uint", bits: 8 },
    jm: { type: "uint", bits: 8 },
    g: { type: "uint", bits: 16, count: SLOTS.shared },
    x: { type: "fixed", scale: 4, bits: 16, per: "player" },
    y: { type: "fixed", scale: 4, bits: 16, per: "player" },
    role: { type: "uint", bits: 8, per: "player" },
    kit: { type: "uint", bits: 8, per: "player" },
    rest: { type: "bool", per: "player" },
    ready: { type: "bool", per: "player" },
    p0: { type: "uint", bits: 8, per: "player" },
    p1: { type: "uint", bits: 8, per: "player" },
    p2: { type: "uint", bits: 8, per: "player" },
    p3: { type: "uint", bits: 8, per: "player" },
    p4: { type: "uint", bits: 8, per: "player" },
    p5: { type: "uint", bits: 8, per: "player" },
    good: { type: "players" },
    bad: { type: "players" },
    beat: { type: "bool" },
    pulse: { type: "bool" },
    beep: { type: "bool" },
    go: { type: "bool" },
    ding: { type: "bool" },
    won: { type: "bool" },
    lost: { type: "bool" },
    wow: { type: "bool" },
  },
};

export const INTENT = {
  mx: { min: -1, max: 1, neutral: 0 },
  my: { min: -1, max: 1, neutral: 0 },
  // A range, not a list: a key and a touch at once add up to 2, which a range clamps to 1 and a list drops to 0.
  act: { min: 0, max: 1, neutral: 0 },
  kit: { min: 0, max: 7, neutral: 0 },
  // Said by the meeting's own button, not by the action: a stray press does not end the meeting.
  ready: { min: 0, max: 1, neutral: 0 },
  s0: { min: 0, max: SIGNAL_MAX, neutral: 0 },
  s1: { min: 0, max: SIGNAL_MAX, neutral: 0 },
  s2: { min: 0, max: SIGNAL_MAX, neutral: 0 },
  s3: { min: 0, max: SIGNAL_MAX, neutral: 0 },
  s4: { min: 0, max: SIGNAL_MAX, neutral: 0 },
  s5: { min: 0, max: SIGNAL_MAX, neutral: 0 },
};
