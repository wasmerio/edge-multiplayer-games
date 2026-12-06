import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Game, SNAPSHOT, INTENT, READY_TICKS, ROOT_TICKS, BLOOM_CD, LEAD_CD, HARVEST_TICKS, HARVESTS, cross, unpack } from "../public/game.js";
import { validateSimulation } from "../../engine/sim.js";
import { defineSnapshot } from "../../engine/schema.js";
import { seededRng } from "../../engine/rng.js";
import { replay } from "../../engine/replay.js";
import { MAX_PLAYERS_PER_ROOM, SNAPSHOT_BUDGET_BYTES } from "../../engine/params.js";
import { arenaOf, build, playReference } from "./reference.mjs";
const schema = defineSnapshot(SNAPSHOT);
const fixtureUrl = new URL("./replay.ndjson", import.meta.url);
const neutral = n => Object.freeze(Array(n).fill(0));
function live(n = 2) {
  const game = build(n, {}, seededRng(5));
  game.startRound();
  for (let i = 0; i < READY_TICKS; i++) game.step(neutral(n));
  game.board.fill(-1);
  game.p[0].cell = 24;
  if (n > 1) game.p[1].cell = 0;
  return game;
}
if (process.env.RECORD === "1") fs.writeFileSync(fixtureUrl, playReference());

test("the simulation satisfies the engine shape", () => {
  assert.equal(validateSimulation(Game, { arena: arenaOf(2) }), true);
});
test("a snapshot fits its budget at the player cap and round-trips", () => {
  const game = build(MAX_PLAYERS_PER_ROOM, {}, seededRng(4));
  game.startRound();
  let snap;
  for (let i = 0; i < 100; i++) snap = game.step(neutral(MAX_PLAYERS_PER_ROOM));
  const bytes = schema.encode(snap, MAX_PLAYERS_PER_ROOM);
  assert.ok(bytes.byteLength <= SNAPSHOT_BUDGET_BYTES * MAX_PLAYERS_PER_ROOM);
  assert.deepEqual(schema.decode(bytes, MAX_PLAYERS_PER_ROOM), snap);
});
test("the committed fixture replays to its recorded state", () => {
  const reached = replay(fs.readFileSync(fixtureUrl, "utf8"), build);
  assert.ok(reached.round >= 3);
});
test("two runs from one seed reach the same state", () => { assert.equal(playReference(), playReference()); });
test("one player, and a seat that has sent no input, are both fine", () => {
  const game = build(1, {}, seededRng(2)); game.startRound();
  for (let i = 0; i < READY_TICKS + 10; i++) game.step(Object.freeze([0]));
  assert.equal(game.tick, READY_TICKS + 10);
});
test("countdown freezes actions, advances ticks, and consumes held bloom", () => {
  const game = build(2, {}, seededRng(1)); game.startRound();
  const start = game.p[0].cell, beeps = [];
  let snap;
  const held = Object.freeze([Object.freeze({ bloom: 1, mx: 1 }), 0]);
  for (let i = 0; i < READY_TICKS; i++) { snap = game.step(held); if (snap.beep) beeps.push(snap.k); }
  assert.equal(game.p[0].cell, start);
  assert.deepEqual(beeps, [1, 21, 41]); assert.ok(snap.go);
  assert.deepEqual(game.step(held).planted, []);
});
test("walking paints once, holding moves on the seventh subsequent tick", () => {
  const game = live();
  assert.equal(game.step([{ mx: 1 }, 0]).cell[0], 25);
  assert.equal(game.board[25], 0);
  for (let i = 0; i < 6; i++) assert.equal(game.step([{ mx: 1 }, 0]).cell[0], 25);
  assert.equal(game.step([{ mx: 1 }, 0]).cell[0], 26);
});
test("simultaneous arrivals neutralise the contested plot", () => {
  const game = live(); game.p[0].cell = 23; game.p[1].cell = 25;
  game.step([{ mx: 1 }, { mx: -1 }]);
  assert.equal(game.board[24], -1);
  assert.equal(game.p[0].cell, game.p[1].cell);
});
test("bloom roots for exactly eighteen subsequent ticks and claims a cross", () => {
  const game = live(1);
  const first = game.step([{ bloom: 1 }]); assert.deepEqual(first.planted, [0]);
  assert.equal(first.root[0], ROOT_TICKS);
  for (let i = 1; i < ROOT_TICKS; i++) assert.deepEqual(game.step([{ bloom: 1, mx: 1 }]).bloomed, []);
  const snap = game.step([{ bloom: 1, mx: 1 }]);
  assert.deepEqual(snap.bloomed, [0]); assert.equal(snap.cell[0], 24);
  assert.equal(snap.land[0], 9); assert.equal(snap.cd[0], BLOOM_CD);
  assert.deepEqual(unpack(snap.tiles), game.board);
  assert.ok(cross(24).every(c => game.board[c] === 0));
});
test("arrival snips even on the last root tick, without erasing older territory", () => {
  const game = live(); game.p[0].root = 1; game.p[1].cell = 23; game.board[17] = 0;
  const snap = game.step([0, { mx: 1 }]);
  assert.deepEqual(snap.snipped, [0]); assert.deepEqual(snap.bloomed, []);
  assert.equal(snap.root[0], 0); assert.equal(snap.cd[0], 36); assert.equal(snap.hurt[0], 15);
  assert.equal(game.board[24], 1); assert.equal(game.board[17], 0);
});
test("overlapping simultaneous blooms are neutral, independent of seat order", () => {
  const game = live(); game.p[1].cell = 26; game.p.forEach(p => { p.root = 1; });
  const snap = game.step(neutral(2));
  assert.deepEqual(snap.bloomed, [0, 1]); assert.equal(game.board[25], -1);
  assert.equal(game.board[17], 0); assert.equal(game.board[19], 1);
});
test("last-tick paint is harvested and final harvest is double", () => {
  const game = live(); game.t = 1; game.harvest = HARVESTS - 1;
  const snap = game.step([{ mx: 1 }, 0]);
  assert.deepEqual(game.scores, [2, 0]); assert.deepEqual(snap.scored, [0]);
  assert.equal(snap.earned[0], 2); assert.ok(snap.bell && snap.finished && snap.over);
  assert.equal(game.step([{ bloom: 1 }, 0]).k, snap.k + 1);
  assert.deepEqual(game.scores, [2, 0]);
});
test("every round ends exactly at tick 960, including neutral solo play", () => {
  const game = build(1, {}, seededRng(2)); game.startRound();
  for (let t = 1; t < READY_TICKS + HARVEST_TICKS * HARVESTS; t++) assert.equal(game.step(neutral(1)).over, false);
  assert.equal(game.step(neutral(1)).over, true); assert.equal(game.scores[0], 6);
});
test("leader recharge handicap and tied lead", () => {
  const game = live(); game.scores = [20, 10]; game.startRound(); assert.equal(game.lead, 0);
  game.ready = 0; game.p[0].root = 1;
  assert.equal(game.step(neutral(2)).cd[0], LEAD_CD);
  game.scores = [20, 20]; game.startRound(); assert.equal(game.lead, -1);
});
test("disconnect clears territory and excludes the seat from later rounds and victory", () => {
  const game = live(); game.board[2] = 1; game.p[1].root = 10; game.scores = [4, 100];
  game.disconnect(1); assert.equal(game.board[2], -1); assert.equal(game.winner(4), 0);
  game.startRound(); const snap = game.step([0, { bloom: 1, mx: 1 }]);
  assert.equal(snap.active[1], false); assert.equal(snap.root[1], 0); assert.equal(snap.land[1], 0);
});
test("full rounds encode at every count, including worst-case solo budget", () => {
  for (let n = 1; n <= 8; n++) {
    const game = build(n, {}, seededRng(4)); game.startRound();
    for (let tick = 0; tick < 960; tick++) {
      const snap = game.step(Array.from({ length: n }, (_, i) => ({ mx: tick % 70 < 35 ? 1 : -1, my: i % 2, bloom: tick % 95 < 1 ? 1 : 0 })));
      const bytes = schema.encode(snap, n);
      assert.ok(bytes.byteLength <= n * SNAPSHOT_BUDGET_BYTES);
      assert.deepEqual(schema.decode(bytes, n), snap);
    }
  }
});
test("a winner needs the target and a clear connected lead", () => {
  const game = build(2, {}, seededRng(3)); game.scores = [3, 3]; assert.equal(game.winner(3), -1);
  game.scores = [4, 3]; assert.equal(game.winner(3), 0);
});
test("intent contains exactly the three controls", () => { assert.deepEqual(Object.keys(INTENT), ["mx", "my", "bloom"]); });
