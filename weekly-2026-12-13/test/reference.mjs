// The reference match behind test/replay.ndjson. Re-record after a rule change:
//   RECORD=1 npm test
import * as rules from "../public/game.js";
import { seededRng } from "../../engine/rng.js";
import { arenaFor } from "../../engine/render2d.js";
import { record } from "../../engine/replay.js";

export const SEED = 123917529;
export const PLAYERS = 4;
// The board the host builds: the game's exported ARENA (a size, or a function of the player count), else the engine's default.
export const arenaOf = (n) => (typeof rules.ARENA === "function" ? rules.ARENA(n) : rules.ARENA ?? arenaFor(n));
export const build = (n, opts, rng) => new rules.Game(n, opts?.arena ? opts : { arena: arenaOf(n) }, rng);

// Script every field, solving each shared board with a different pace per seat.
function bot(game, seat, tick) {
  const p = game.p[seat];
  const plan = rules.planRoute(game.types, game.inlet, game.outlet, p.rot);
  const cell = plan?.path.find((c) => rules.ports(game.types, p.rot, c) !== rules.ports(game.types, plan.rot, c));
  if (cell === undefined || p.done || tick % (seat + 3) !== 0) return { mx: 0, my: 0, turn: 0 };
  const dx = cell % 3 - p.cursor % 3;
  const dy = Math.floor(cell / 3) - Math.floor(p.cursor / 3);
  return { mx: Math.sign(dx), my: dx ? 0 : Math.sign(dy), turn: cell === p.cursor ? 1 : 0 };
}

export function playReference() {
  const game = build(PLAYERS, {}, seededRng(SEED));
  const rec = record({ seed: SEED, tickHz: 30, players: PLAYERS });
  for (let round = 0; round < 3; round++) {
    rec.round();
    game.startRound();
    for (let tick = 0; tick < 1500 && !game.roundOver; tick++) {
      const intents = Array.from({ length: PLAYERS }, (_, seat) => bot(game, seat, tick));
      rec.tick(intents);
      game.step(intents);
    }
  }
  return rec.finish(game);
}
