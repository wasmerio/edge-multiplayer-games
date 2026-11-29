import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Game, SNAPSHOT, INTENT, READY_TICKS, AIM_TICKS, FLIGHT_TICKS, RESULT_TICKS, ENDS, PHASE, landing, tee } from "../public/game.js";
import { validateSimulation } from "../../engine/sim.js";
import { defineSnapshot } from "../../engine/schema.js";
import { seededRng } from "../../engine/rng.js";
import { replay } from "../../engine/replay.js";
import { MAX_PLAYERS_PER_ROOM, SNAPSHOT_BUDGET_BYTES } from "../../engine/params.js";
import { arenaOf, build, playReference } from "./reference.mjs";

const schema = defineSnapshot(SNAPSHOT);
const fixtureUrl = new URL("./replay.ndjson", import.meta.url);
const neutral = (n) => Object.freeze(Array.from({ length: n }, () => Object.freeze({ aim: 0, bowl: 0 })));
function live(n = 2) {
  const game = build(n, {}, seededRng(5));
  game.startRound();
  for (let i = 0; i < READY_TICKS; i++) game.step(neutral(n));
  return game;
}
if (process.env.RECORD === "1") fs.writeFileSync(fixtureUrl, playReference());

// Engine checks.
test("the simulation satisfies the engine shape", () => {
  assert.equal(validateSimulation(Game, { arena: arenaOf(2) }), true);
});
test("a snapshot fits its budget at the player cap and round-trips", () => {
  const game = build(MAX_PLAYERS_PER_ROOM, {}, seededRng(4));
  game.startRound();
  let snap;
  for (let i = 0; i < 100; i++) snap = game.step(neutral(MAX_PLAYERS_PER_ROOM));
  const bytes = schema.encode(snap, MAX_PLAYERS_PER_ROOM);
  assert.ok(bytes.byteLength <= SNAPSHOT_BUDGET_BYTES * MAX_PLAYERS_PER_ROOM, bytes.byteLength + " bytes");
  const back = schema.decode(bytes, MAX_PLAYERS_PER_ROOM);
  assert.equal(back.tx, snap.tx);
  assert.deepEqual(back.thrown, snap.thrown);
  back.angle.forEach((value, i) => assert.ok(Math.abs(value - snap.angle[i]) <= 1 / 20));
});
test("the committed fixture replays to its recorded state", () => {
  const reached = replay(fs.readFileSync(fixtureUrl, "utf8"), build);
  assert.ok(reached.round >= 3, "played " + reached.round + " rounds");
});
test("two runs from one seed reach the same state", () => {
  assert.equal(playReference(), playReference());
});
test("one player, and a seat that has sent no input, are both fine", () => {
  const game = build(1, {}, seededRng(2));
  game.startRound();
  for (let i = 0; i < READY_TICKS + 10; i++) game.step(Object.freeze([0]));
  assert.equal(game.tick, READY_TICKS + 10);
  assert.equal(game.p[0].shots, 0);
});

// Rule scenarios.
test("countdown advances every tick; a held key cannot precharge", () => {
  const game = build(2, {}, seededRng(5));
  game.startRound();
  const held = Object.freeze([Object.freeze({ aim: 1, bowl: 1 }), 0]);
  const beeps = [];
  let snap;
  for (let t = 0; t < READY_TICKS; t++) { snap = game.step(held); if (snap.beep) beeps.push(snap.k); }
  assert.deepEqual(beeps, [1, 31]);
  assert.equal(snap.go, true);
  assert.equal(snap.angle[0], 0);
  assert.equal(game.step(held).charge[0], 0);
  game.step(neutral(2));
  assert.deepEqual(game.step(held).charged, [0]);
});
test("hold twenty ticks then release: deterministic endpoint and one landing exactly thirty ticks later", () => {
  const game = live(1);
  game.wind = 20;
  for (let t = 0; t < 20; t++) game.step([{ aim: 0, bowl: 1 }]);
  assert.equal(game.p[0].charge, 20);
  const shot = game.step(neutral(1));
  const origin = tee(arenaOf(1));
  assert.deepEqual(shot.thrown, [0]);
  assert.equal(shot.x1[0], origin.x + 20);
  assert.equal(shot.y1[0], origin.y - 200);
  assert.equal(shot.age[0], 0);
  for (let t = 1; t < FLIGHT_TICKS; t++) assert.deepEqual(game.step(neutral(1)).landed, []);
  const landed = game.step(neutral(1));
  assert.deepEqual(landed.landed, [0]);
  assert.equal(landed.k, READY_TICKS + 21 + FLIGHT_TICKS);
  assert.deepEqual(game.step(neutral(1)).landed, []);
});
test("best of two scores; exact nearest ties share bonus without seat priority", () => {
  const game = live(3);
  game.tx = 320; game.ty = 200;
  Object.assign(game.p[0], { shots: 2, x1: 500, y1: 200, x2: 320, y2: 200 });
  Object.assign(game.p[1], { shots: 1, x1: 320, y1: 200 });
  Object.assign(game.p[2], { shots: 1, x1: 370, y1: 200 });
  game.phase = PHASE.SETTLE; game.t = 1;
  const snap = game.step(neutral(3));
  assert.deepEqual(snap.award, [7, 7, 3]);
  assert.deepEqual(snap.closest, [true, true, false]);
  assert.deepEqual(game.scores, [7, 7, 3]);
  assert.equal(snap.measured, true);
  game.step(neutral(3));
  assert.deepEqual(game.scores, [7, 7, 3], "measurement is not scored twice");
});
test("late ends double awards, and an unthrown bowl cannot score", () => {
  const game = live(2);
  game.end = 2;
  Object.assign(game.p[0], { shots: 1, x1: game.tx + 24, y1: game.ty });
  Object.assign(game.p[1], { shots: 0, x1: game.tx, y1: game.ty });
  game.phase = PHASE.SETTLE; game.t = 1;
  const snap = game.step(neutral(2));
  assert.deepEqual(snap.award, [14, 0]);
  assert.deepEqual(snap.missed, [1]);
});
test("deadline releases a charged bowl, completes its flight, then measures", () => {
  const game = live(1);
  game.wind = 0;
  const at = landing(0, 20, 0, arenaOf(1));
  game.tx = at.x; game.ty = at.y;
  for (let t = 0; t < 19; t++) game.step([{ bowl: 1 }]);
  game.t = 1;
  const snap = game.step([{ bowl: 1 }]);
  assert.deepEqual(snap.thrown, [0]);
  assert.equal(snap.phase, PHASE.SETTLE);
  for (let t = 0; t < FLIGHT_TICKS - 1; t++) game.step(neutral(1));
  assert.equal(game.scores[0], 0);
  const measured = game.step(neutral(1));
  assert.deepEqual(measured.landed, [0]);
  assert.equal(measured.award[0], 7);
});
test("all-neutral rounds have an exact finite duration for one through eight seats", () => {
  for (let n = 1; n <= 8; n++) {
    const game = build(n, {}, seededRng(n)); game.startRound();
    const ticks = READY_TICKS + ENDS * (AIM_TICKS + FLIGHT_TICKS + RESULT_TICKS);
    for (let t = 1; t <= ticks; t++) {
      const snap = game.step(neutral(n));
      assert.equal(snap.over, t === ticks);
      assert.ok(schema.encode(snap, n).byteLength <= SNAPSHOT_BUDGET_BYTES * n);
    }
    assert.equal(game.step(neutral(n)).k, ticks + 1);
  }
});
test("disconnect cancels charging, excludes scoring and victory, persists across rounds", () => {
  const game = live(2);
  game.step([{ bowl: 1 }, { bowl: 1 }]);
  game.disconnect(1);
  Object.assign(game.p[1], { shots: 1, x1: game.tx, y1: game.ty });
  game.phase = PHASE.SETTLE; game.t = 1;
  const snap = game.step([{ bowl: 0 }, { aim: 1, bowl: 0 }]);
  assert.equal(snap.active[1], false);
  assert.equal(snap.holding[1], false);
  assert.equal(game.scores[1], 0);
  game.scores = [60, 100];
  assert.equal(game.winner(60), 0);
  game.startRound();
  assert.equal(game.step(neutral(2)).active[1], false);
});
test("a winner needs the target and a clear lead", () => {
  const game = build(2, {}, seededRng(3));
  game.scores = [60, 60]; assert.equal(game.winner(60), -1);
  game.scores = [61, 60]; assert.equal(game.winner(60), 0);
});
test("the intent declares only what the game reads", () => {
  assert.deepEqual(Object.keys(INTENT), ["aim", "bowl"]);
});
