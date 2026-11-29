// The reference match behind test/replay.ndjson. Re-record after a rule change:
//   RECORD=1 npm test
import * as rules from "../public/game.js";
import { seededRng } from "../../engine/rng.js";
import { arenaFor } from "../../engine/render2d.js";
import { record } from "../../engine/replay.js";

export const SEED = 1580801135;
export const PLAYERS = 4;
// The board the host builds: the game's exported ARENA (a size, or a function of the player count), else the engine's default.
export const arenaOf = (n) => (typeof rules.ARENA === "function" ? rules.ARENA(n) : rules.ARENA ?? arenaFor(n));
export const build = (n, opts, rng) => new rules.Game(n, opts?.arena ? opts : { arena: arenaOf(n) }, rng);

// Aim against the crosswind, then charge and release. Every intent value is used.
export function scriptIntent(game, seat) {
  const p = game.p[seat];
  if (game.phase !== rules.PHASE.AIM || p.shots >= 2 || p.age < rules.FLIGHT_TICKS || game.gone[seat]) return { aim: 0, bowl: 0 };
  const origin = rules.tee(game.arena);
  const error = seat * 14 * (p.shots ? -1 : 1);
  const dx = game.tx - origin.x - game.wind + error;
  const dy = origin.y - game.ty;
  const desired = Math.atan2(dx, dy) * 180 / Math.PI;
  const charge = Math.max(1, Math.min(rules.MAX_CHARGE, Math.round((Math.hypot(dx, dy) - 80) / 6)));
  const delta = desired - p.angle;
  return { aim: Math.abs(delta) > 0.65 ? Math.sign(delta) : 0, bowl: (p.holding || Math.abs(delta) < 2) && p.charge < charge ? 1 : 0 };
}

export function playReference() {
  const game = build(PLAYERS, {}, seededRng(SEED));
  const rec = record({ seed: SEED, tickHz: 30, players: PLAYERS });
  for (let round = 0; round < 3; round++) {
    rec.round();
    game.startRound();
    for (let tick = 0; tick < 1500 && !game.roundOver; tick++) {
      const intents = Array.from({ length: PLAYERS }, (_, seat) => scriptIntent(game, seat));
      rec.tick(intents);
      game.step(intents);
    }
  }
  return rec.finish(game);
}
