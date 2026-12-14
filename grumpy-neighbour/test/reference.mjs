// The reference match behind test/replay.ndjson. Re-record after a rule change:
//   RECORD=1 npm test
import * as rules from "../public/game.js";
import { toIntent } from "../public/challenges/contract.js";
import { seededRng } from "../../engine/rng.js";
import { arenaFor } from "../../engine/render2d.js";
import { record } from "../../engine/replay.js";

export const SEED = 341152172;
export const PLAYERS = 3;
export const STREETS = 2;
// The board the host builds: the game's exported ARENA (a size, or a function of the player count), else the engine's default.
export const arenaOf = (n) => (typeof rules.ARENA === "function" ? rules.ARENA(n) : rules.ARENA ?? arenaFor(n));
export const build = (n, opts, rng) => new rules.Game(n, opts?.arena ? opts : { arena: arenaOf(n), ...opts }, rng);

const { PHASE, BEAT, STREET, gateX, spots } = rules;
const toward = (from, to, grain) => Math.sign(Math.round((to - from) / grain));

// A scripted caroller. `skill` says how many knocks it answers: 1 is flawless, 0 never knocks.
export function caroller(game, seat, skill = 1) {
  if (game.phase === PHASE.MEET) return game.tick > 20 + seat * 7 ? { ready: 1 } : {};
  const me = game.p[seat];
  if (game.phase === PHASE.WALK) {
    if (me.x < gateX(game.house) - 40 - seat * 30) return { mx: 1 };
    // The first caroller at the door rings once the whole party stands at the gate.
    const gathered = game.active().every((i) => Math.abs(game.p[i].x - gateX(game.house)) <= STREET.zone);
    return seat === game.active()[0] && gathered && game.tick % 2 === 0 ? { act: 1 } : {};
  }
  if (game.phase === PHASE.PICK) {
    // A different volunteer at every house, so every skill gets its turn.
    const fresh = game.candidates();
    const j = (fresh.indexOf(seat) - game.house + fresh.length * 4) % fresh.length;
    if (j < 0 || j >= game.cur.castSize) return {};
    const spot = spots(game.house, game.cur.castSize)[j];
    const mx = toward(me.x, spot.x, STREET.speed);
    const my = toward(me.y, spot.y, STREET.speed * 0.7);
    return { ...(mx && { mx }), ...(my && { my }) };
  }
  if (game.phase === PHASE.TRIAL || game.phase === PHASE.PLAY) {
    const trial = game.phase === PHASE.TRIAL;
    const j = game.cast.indexOf(seat);
    if (j < 0) return !trial && game.ct % BEAT < 2 ? { act: 1 } : {};
    // The first try of a practice starts when the cast has pressed "ready".
    if (trial && game.wait > 0) return game.aux === 0 && !game.ready[seat] && game.tick % 4 < 2 ? { act: 1 } : {};
    // A sloppy caroller drops inputs in the real round, and fumbles the first try of a trial.
    const lazy = skill < 1 && (trial ? game.aux === 0 && game.ct % 3 === 0 : (game.ct * 7 + seat * 13) % 10 >= skill * 10);
    return lazy ? {} : toIntent(game.cur.def, game.cur.def.perfect(trial ? game.cur.trial : game.cur.spec, game.ct, j));
  }
  return {};
}

export const SKILL = [1, 0.6, 0.2];

export function playStreet(game, skills = SKILL, onTick = () => {}, onSnapshot = () => {}) {
  game.startRound();
  for (let tick = 0; tick < 12000 && !game.roundOver; tick++) {
    // Every caroller brings a microphone, a camera and a keyboard, so the street draws from every kind of challenge.
    const intents = Array.from({ length: game.n }, (_, seat) => (game.gone[seat] ? 0 : { kit: 7, ...caroller(game, seat, skills[seat % skills.length]) }));
    onTick(intents);
    onSnapshot(game.step(Object.freeze(intents)));
  }
  return game;
}

export function playReference() {
  const game = build(PLAYERS, {}, seededRng(SEED));
  const rec = record({ seed: SEED, tickHz: rules.TICK_HZ, players: PLAYERS });
  for (let street = 0; street < STREETS; street++) {
    rec.round();
    playStreet(game, SKILL, (intents) => rec.tick(intents));
  }
  return rec.finish(game);
}
