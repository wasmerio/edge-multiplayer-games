import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Game, SNAPSHOT, INTENT, READY_TICKS, WORK_TICKS, REVEAL_TICKS, REPAIRS, PHASE, ports, water, planRoute, rotation, setRotation } from "../public/game.js";
import { validateSimulation } from "../../engine/sim.js";
import { defineSnapshot } from "../../engine/schema.js";
import { seededRng } from "../../engine/rng.js";
import { replay } from "../../engine/replay.js";
import { MAX_PLAYERS_PER_ROOM, SNAPSHOT_BUDGET_BYTES } from "../../engine/params.js";
import { arenaOf, build, playReference } from "./reference.mjs";

const schema = defineSnapshot(SNAPSHOT);
const fixtureUrl = new URL("./replay.ndjson", import.meta.url);
const neutral = (n) => Object.freeze(Array.from({ length: n }, () => Object.freeze({ mx: 0, my: 0, turn: 0 })));
function live(n) {
  const game = build(n, {}, seededRng(5));
  game.startRound();
  for (let i = 0; i < READY_TICKS; i++) game.step(neutral(n));
  return game;
}
if (process.env.RECORD === "1") fs.writeFileSync(fixtureUrl, playReference());

test("the simulation satisfies the engine shape", () => {
  assert.equal(validateSimulation(Game, { arena: arenaOf(2) }), true);
});
test("a snapshot fits its budget at the player cap and round-trips", () => {
  for (const n of [1, MAX_PLAYERS_PER_ROOM]) {
    const game = build(n, {}, seededRng(4));
    game.startRound();
    let snap;
    for (let i = 0; i < 100; i++) snap = game.step(neutral(n));
    const bytes = schema.encode(snap, n);
    assert.ok(bytes.byteLength <= SNAPSHOT_BUDGET_BYTES * n, bytes.byteLength + " bytes");
    assert.deepEqual(schema.decode(bytes, n), snap);
  }
});
test("the committed fixture replays to its recorded state", () => {
  const reached = replay(fs.readFileSync(fixtureUrl, "utf8"), build);
  assert.ok(reached.round >= 3, "played " + reached.round + " rounds");
});
test("two runs from one seed reach the same state", () => assert.equal(playReference(), playReference()));
test("one player, and a seat that has sent no input, are both fine", () => {
  const game = build(1, {}, seededRng(2));
  game.startRound();
  for (let i = 0; i < READY_TICKS + 10; i++) game.step(Object.freeze([0]));
  assert.equal(game.tick, READY_TICKS + 10);
  assert.equal(game.scores[0], 0);
});
test("countdown prevents rotation and emits three beeps, then go", () => {
  const game = build(2, {}, seededRng(5));
  game.startRound();
  const before = game.p[0].rot, beeps = [];
  let snap;
  for (let i = 0; i < READY_TICKS; i++) {
    snap = game.step([{ mx: 1, turn: 1 }, 0]);
    if (snap.beep) beeps.push(snap.k);
  }
  assert.deepEqual(beeps, [1, 16, 31]);
  assert.equal(snap.go, true);
  assert.equal(snap.phase, PHASE.WORK);
  assert.equal(game.p[0].rot, before);
  assert.deepEqual(game.step([{ turn: 1 }, 0]).turned, [], "held countdown input is not a new press");
});
test("rotation uses press edges and a six-tick feedback counter", () => {
  const game = live(1), cell = game.p[0].cursor, r = rotation(game.p[0].rot, cell);
  let snap = game.step([{ turn: 1 }]);
  assert.equal(rotation(snap.rot[0], cell), (r + 1) % 4);
  assert.equal(snap.flash[0], 6);
  assert.deepEqual(snap.turned, [0]);
  snap = game.step([{ turn: 1 }]);
  assert.deepEqual(snap.turned, []);
  assert.equal(snap.flash[0], 5);
  game.step([0]);
  snap = game.step([{ turn: 1 }]);
  assert.equal(rotation(snap.rot[0], cell), (r + 2) % 4);
});
test("cursor moves immediately then repeats on the seventh tick, never wraps", () => {
  const game = live(1);
  game.p[0].cursor = 0;
  assert.equal(game.step([{ mx: 1 }]).cursor[0], 1);
  for (let i = 0; i < 6; i++) assert.equal(game.step([{ mx: 1 }]).cursor[0], 1);
  assert.equal(game.step([{ mx: 1 }]).cursor[0], 2);
  for (let i = 0; i < 15; i++) game.step([{ mx: 1 }]);
  assert.equal(game.p[0].cursor, 2);
  assert.equal(game.step([{ my: 1 }]).cursor[0], 5);
});
test("water requires reciprocal ports and the correct outlet", () => {
  let rot = 0;
  for (let c = 0; c < 3; c++) rot = setRotation(rot, c, 1);
  assert.deepEqual(water(0, rot, 0, 0), { wet: 7, connected: true });
  assert.equal(water(0, rot, 0, 1).connected, false);
  rot = setRotation(rot, 1, 0);
  assert.deepEqual(water(0, rot, 0, 0), { wet: 1, connected: false });
});
test("simultaneous first links share the bonus, later links score only base", () => {
  const game = live(3);
  const solution = planRoute(game.types, game.inlet, game.outlet).rot;
  game.p[0].rot = solution;
  game.p[1].rot = solution;
  let snap = game.step(neutral(3));
  assert.deepEqual(snap.linked, [0, 1]);
  assert.deepEqual(game.scores, [5, 5, 0]);
  game.p[2].rot = solution;
  snap = game.step(neutral(3));
  assert.deepEqual(snap.linked, [2]);
  assert.deepEqual(game.scores, [5, 5, 3]);
  assert.deepEqual(snap.earned, [5, 5, 3]);
  game.step(neutral(3));
  assert.deepEqual(game.scores, [5, 5, 3]);
});
test("three repairs end at the exact tick even with idle players", () => {
  const game = build(2, {}, seededRng(3));
  game.startRound();
  const duration = READY_TICKS + REPAIRS * (WORK_TICKS + REVEAL_TICKS);
  let snap;
  const deadlines = [];
  for (let k = 1; k <= duration; k++) {
    snap = game.step(neutral(2));
    if (snap.closed) deadlines.push(k);
    assert.equal(snap.over, k === duration);
  }
  assert.deepEqual(deadlines, [405, 810, 1215]);
  assert.equal(snap.end, true);
  assert.equal(snap.k, 1260);
  assert.deepEqual(game.scores, [0, 0]);
  assert.equal(game.step([0, 0]).end, false);
  assert.equal(game.tick, 1261);
});
test("generated boards are dry at start and solvable for many seeds", () => {
  for (let seed = 1; seed <= 100; seed++) {
    const game = build(1, {}, seededRng(seed));
    game.startRound();
    assert.equal(water(game.types, game.p[0].rot, game.inlet, game.outlet).connected, false);
    const solution = planRoute(game.types, game.inlet, game.outlet, game.p[0].rot);
    assert.ok(solution);
    assert.ok(water(game.types, solution.rot, game.inlet, game.outlet).connected);
    assert.ok(solution.path.length >= 3);
    assert.ok(ports(game.types, solution.rot, game.inlet * 3) & 8);
  }
});
test("disconnected seats cannot act, score or win, including later rounds", () => {
  const game = live(2);
  game.disconnect(1);
  game.p[1].rot = planRoute(game.types, game.inlet, game.outlet).rot;
  const before = game.p[1].rot;
  const snap = game.step([0, { turn: 1, mx: 1 }]);
  assert.deepEqual(snap.active, [true, false]);
  assert.equal(game.p[1].rot, before);
  assert.deepEqual(game.scores, [0, 0]);
  game.scores = [30, 100];
  assert.equal(game.winner(30), 0);
  game.startRound();
  assert.equal(game.step([0, 0]).active[1], false);
});
test("a match winner needs target and a clear connected lead", () => {
  const game = build(2, {}, seededRng(3));
  game.scores = [30, 30];
  assert.equal(game.winner(30), -1);
  game.scores = [31, 30];
  assert.equal(game.winner(30), 0);
});
test("the intent declares only what the game reads", () => assert.deepEqual(Object.keys(INTENT), ["mx", "my", "turn"]));
