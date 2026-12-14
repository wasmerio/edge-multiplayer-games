import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  Game, SNAPSHOT, INTENT, PHASE, ROLE, TICKS, FAST_TICKS, TRIAL_LEVEL, CHEER, SUPPORT, BEAT, HOUSES, MOOD, NO_CHALLENGE, specFor,
  REGISTRY, STREET, gateX, spots, sanitize, newJourney,
} from "../public/game.js";
import { Show } from "../public/show/rules.js";
import { kitOf, toIntent } from "../public/challenges/contract.js";
import { createGlide } from "../public/kit/motion.js";
import { levelFor, challengeFor } from "../public/world/journey.js";
import { validateSimulation } from "../../engine/sim.js";
import { defineSnapshot } from "../../engine/schema.js";
import { seededRng } from "../../engine/rng.js";
import { replay } from "../../engine/replay.js";
import { MAX_PLAYERS_PER_ROOM, SNAPSHOT_BUDGET_BYTES } from "../../engine/params.js";
import { arenaOf, build, caroller, playReference, playStreet, STREETS } from "./reference.mjs";

const schema = defineSnapshot(SNAPSHOT);
const fixtureUrl = new URL("./replay.ndjson", import.meta.url);
const idle = (n) => Object.freeze(new Array(n).fill(0));
const LAB = { lab: { ids: ["doorbell"], fast: true } };
// A party that has already been through the meeting before the first street.
const MET = (n) => ({ met: new Array(n).fill(true) });

// Steps until the phase is reached; returns the last snapshot.
function until(game, phase, intents = () => idle(game.n), limit = 5000) {
  let snap;
  for (let i = 0; i < limit && game.phase !== phase; i++) snap = game.step(intents(game));
  assert.equal(game.phase, phase, `never reached phase ${phase}`);
  return snap;
}
const everyone = (game, play) => () => Object.freeze(Array.from({ length: game.n }, (_, seat) => play(game, seat)));
const flawless = (game) => everyone(game, (g, seat) => caroller(g, seat, 1));

if (process.env.RECORD === "1") fs.writeFileSync(fixtureUrl, playReference());

// ---- engine checks ------------------------------------------------------------

test("the simulation satisfies the engine shape", () => {
  assert.equal(validateSimulation(Game, { arena: arenaOf(2) }), true);
});

test("a snapshot fits its budget with one player and at the cap, and round-trips", () => {
  for (const players of [1, MAX_PLAYERS_PER_ROOM]) {
    const game = build(players, LAB, seededRng(4));
    game.startRound();
    let snap;
    let largest = 0;
    for (let i = 0; i < 400; i++) {
      snap = game.step(flawless(game)());
      largest = Math.max(largest, schema.encode(snap, players).byteLength);
    }
    assert.ok(largest <= SNAPSHOT_BUDGET_BYTES * players, `${largest} bytes for ${players}`);
    const back = schema.decode(schema.encode(snap, players), players);
    assert.equal(back.seed, snap.seed);
    assert.deepEqual(back.hc, snap.hc);
    assert.deepEqual(back.g, snap.g);
    back.x.forEach((value, i) => assert.ok(Math.abs(value - snap.x[i]) <= 1 / 8));
  }
});

test("the committed fixture replays to its recorded state", () => {
  const reached = replay(fs.readFileSync(fixtureUrl, "utf8"), build);
  assert.equal(reached.round, STREETS);
  assert.equal(reached.roundOver, true);
});

test("two runs from one seed reach the same state", () => {
  assert.equal(playReference(), playReference());
});

test("one player who sends nothing gets through a whole street", () => {
  const game = build(1, LAB, seededRng(2));
  game.startRound();
  let ticks = 0;
  while (!game.roundOver && ticks < 20000) { game.step(idle(1)); ticks += 1; }
  assert.equal(game.roundOver, true);
  assert.deepEqual(game.hm, new Array(HOUSES).fill(MOOD.GRUMPY));
  assert.equal(game.winner(0), 0);
});

// ---- the show: phases -----------------------------------------------------------

test("a player at the door rings the bell with the button, and the bell brings the rest along", () => {
  const game = build(3, MET(3), seededRng(5));
  game.startRound();
  game.p[1].x = gateX(0) + STREET.door;
  assert.equal(game.step([0, 0, { act: 1 }]).ph, PHASE.WALK, "a press away from the door rings nothing");
  const snap = game.step([0, { act: 1 }, { act: 1 }]);
  assert.equal(snap.ph, PHASE.KNOCK);
  assert.equal(snap.ding, true);
  assert.equal(snap.k, 2);
  assert.ok(Math.abs(snap.x[0] - gateX(0)) <= STREET.zone, "a straggler stands at the gate");
  assert.ok(Math.abs(snap.x[2] - gateX(0)) <= STREET.zone);
  assert.equal(kitOf(REGISTRY[snap.ch]), 0, "a party with no kit gets a kind that needs none");
  assert.ok(snap.cn >= 1 && snap.cn <= 3);
});

test("the button must be pressed at the door: holding it while walking up does not ring", () => {
  const game = build(1, MET(1), seededRng(5));
  game.startRound();
  game.p[0].x = gateX(0) - STREET.door - STREET.speed * 2 + 1;
  assert.equal(game.step([{ act: 1, mx: 1 }]).ph, PHASE.WALK);
  assert.equal(game.step([{ act: 1, mx: 1 }]).ph, PHASE.WALK);
  assert.equal(game.step([{}]).ph, PHASE.WALK);
  assert.equal(game.step([{ act: 1 }]).ph, PHASE.KNOCK);
});

test("a party that gathers and does not ring is not left waiting", () => {
  const game = build(2, MET(2), seededRng(5));
  game.startRound();
  game.p[0].x = gateX(0);
  assert.equal(game.step(idle(2)).t, 0, "nothing counts down until everyone is at the gate");
  game.p[1].x = gateX(0) - STREET.zone;
  assert.equal(game.step(idle(2)).t, TICKS.gather);
  let snap;
  for (let i = 0; i < TICKS.gather - 1; i++) snap = game.step(idle(2));
  assert.equal(snap.ph, PHASE.WALK);
  assert.equal(game.step(idle(2)).ph, PHASE.KNOCK);
});

test("nobody walks past a house that has not been visited", () => {
  const game = build(1, MET(1), seededRng(5));
  game.startRound();
  game.p[0].x = gateX(0) + STREET.beyond - 1;
  game.p[0].y = STREET.bottom;
  const snap = game.step([{ mx: 1, my: 1 }]);
  assert.equal(snap.x[0], gateX(0) + STREET.beyond);
  assert.equal(snap.y[0], STREET.bottom);
});

test("standing on the porch spot for the hold time makes you the cast", () => {
  const game = build(3, LAB, seededRng(5));
  game.startRound();
  until(game, PHASE.PICK);
  const spot = spots(0, 1)[0];
  game.p[2] = { ...spot };
  let snap;
  for (let i = 0; i < FAST_TICKS.hold - 1; i++) snap = game.step(idle(3));
  assert.equal(snap.ph, PHASE.PICK);
  assert.deepEqual(snap.role, [ROLE.WALK, ROLE.WALK, ROLE.CAST]);
  snap = game.step(idle(3));
  assert.equal(snap.ph, PHASE.TRIAL);
  assert.deepEqual(snap.role, [ROLE.SUPPORT, ROLE.SUPPORT, ROLE.CAST]);
});

test("when nobody steps up, the nearest player is cast when the time runs out", () => {
  const game = build(3, LAB, seededRng(5));
  game.startRound();
  until(game, PHASE.PICK);
  const spot = spots(0, 1)[0];
  game.p[0] = { x: spot.x - 120, y: spot.y + 60 };
  game.p[1] = { x: spot.x + 40, y: spot.y + 40 };
  game.p[2] = { x: spot.x - 90, y: spot.y + 60 };
  for (let i = 0; i < FAST_TICKS.pick - 1; i++) assert.equal(game.step(idle(3)).ph, PHASE.PICK);
  const snap = game.step(idle(3));
  assert.equal(snap.ph, PHASE.TRIAL);
  assert.deepEqual(game.cast, [1]);
  assert.equal(snap.x[1], spot.x);
});

test("whoever just performed rests at the next house, unless the party is too small", () => {
  const game = build(3, LAB, seededRng(5));
  game.startRound();
  until(game, PHASE.PICK);
  game.p[0] = { ...spots(0, 1)[0] };
  until(game, PHASE.VERDICT);
  assert.deepEqual(game.rest, [true, false, false]);
  until(game, PHASE.PICK);
  game.p[0] = { ...spots(1, 1)[0] };
  for (let i = 0; i < FAST_TICKS.hold + 5; i++) game.step(idle(3));
  assert.equal(game.phase, PHASE.PICK, "a resting player on the spot does not count");
  assert.deepEqual(game.candidates(), [1, 2]);

  const pair = build(1, LAB, seededRng(5));
  pair.startRound();
  until(pair, PHASE.BRIEF);
  assert.deepEqual(pair.cast, [0], "a party of one skips the pick");
});

test("the finale house is for everyone", () => {
  const game = build(3, LAB, seededRng(5));
  game.startRound();
  let snap;
  while (game.house < HOUSES - 1) snap = game.step(flawless(game)());
  snap = until(game, PHASE.BRIEF, flawless(game));
  assert.equal(snap.fin, true);
  assert.equal(snap.cn, 3);
  assert.deepEqual(snap.role, [ROLE.CAST, ROLE.CAST + 1, ROLE.CAST + 2]);
});

test("a new party meets first: the street starts when everyone has said ready, or after a while", () => {
  const game = build(2, {}, seededRng(5));
  game.startRound();
  let snap = game.step(idle(2));
  assert.equal(snap.ph, PHASE.MEET);
  assert.equal(snap.t, TICKS.meet - 1);
  snap = game.step(Object.freeze([{ act: 1 }, 0]));
  assert.deepEqual(snap.ready, [false, false], "the action button does not end the meeting");
  snap = game.step(Object.freeze([{ ready: 1 }, 0]));
  assert.deepEqual(snap.ready, [true, false]);
  assert.deepEqual(snap.good, [0]);
  for (let i = 0; i < 50; i++) snap = game.step(idle(2));
  assert.equal(snap.ph, PHASE.MEET, "one caroller is not the party");
  snap = game.step(Object.freeze([0, { ready: 1 }]));
  for (let i = 1; i < TICKS.cue; i++) snap = game.step(idle(2));
  assert.equal(snap.ph, PHASE.WALK);
  assert.equal(snap.go, true);
  assert.deepEqual(game.met, [true, true]);

  const next = build(2, { met: game.met, journey: game.journey }, seededRng(6));
  next.startRound();
  assert.equal(next.step(idle(2)).ph, PHASE.WALK, "a party that has met does not meet again");

  const quiet = build(1, {}, seededRng(5));
  quiet.startRound();
  for (let i = 1; i < TICKS.meet; i++) quiet.step(idle(1));
  assert.equal(quiet.phase, PHASE.MEET);
  assert.equal(quiet.step(idle(1)).ph, PHASE.WALK, "nobody is waited for forever");
});

test("a challenge that needs a microphone or a camera casts only those who have one on", () => {
  const game = build(3, { lab: { ids: ["statues"], fast: true } }, seededRng(5));
  game.lab = null;
  const camera = Object.freeze([{ kit: 0 }, { kit: 2 }, { kit: 7 }]);
  game.startRound();
  game.met.fill(true);
  game.phase = PHASE.WALK;
  game.step(camera);
  assert.deepEqual(game.able(REGISTRY.findIndex((def) => def.id === "statues")), [1, 2]);
  assert.deepEqual(game.able(REGISTRY.findIndex((def) => def.id === "wishlist")), [2]);
  assert.deepEqual(game.able(0), [0, 1, 2], "the bell button is on every device");
  game.kit = [0, 0, 0];
  assert.deepEqual(game.able(REGISTRY.findIndex((def) => def.id === "statues")), [0, 1, 2], "nobody is not an answer");
});

test("the cast practises first: the trial does not count, and one good try ends it", () => {
  const game = build(2, LAB, seededRng(5));
  game.startRound();
  until(game, PHASE.PICK);
  game.p[0] = { ...spots(0, 1)[0] };
  const first = until(game, PHASE.TRIAL);
  assert.equal(first.t, FAST_TICKS.trial);
  assert.equal(first.lvl, 1, "the level on the wire is the real round's");
  let snap;
  for (let i = 0; i < 20; i++) snap = game.step(idle(2));
  assert.equal(snap.hold, true, "the practice waits for the cast");
  assert.equal(snap.t, FAST_TICKS.trial, "and its clock stands still meanwhile");
  snap = game.step(Object.freeze([{ act: 1 }, 0]));
  assert.deepEqual(snap.ready, [true, false]);
  assert.deepEqual(snap.good, [0], "saying ready answers back");
  for (let i = 1; i < FAST_TICKS.cue; i++) snap = game.step(idle(2));
  assert.equal(snap.hold, true);
  let ticks = 0;
  while (game.phase === PHASE.TRIAL) { snap = game.step(flawless(game)()); ticks += 1; }
  // One more tick of the cue, then the try. Doorbell notices its end on the tick after its last one.
  const one = 1 + specFor(REGISTRY[0], game.journey.seed, 0, 0, TRIAL_LEVEL, 1).total + 1;
  assert.equal(ticks, one, "a flawless try is one pass through the trial instance");
  assert.equal(snap.ph, PHASE.BRIEF);
  assert.equal(snap.cheer, 0);
  assert.deepEqual(snap.g, new Array(8).fill(0));
  assert.deepEqual(game.scores, [0, 0]);
  assert.equal(game.hm[0], MOOD.NONE);
  assert.equal(game.journey.houses.length, 0);
});

test("a trial nobody passes starts over, and ends at its time limit", () => {
  const game = build(1, LAB, seededRng(5));
  game.startRound();
  until(game, PHASE.TRIAL);
  let snap;
  for (let i = 1; i < FAST_TICKS.ready; i++) snap = game.step(idle(1));
  assert.equal(snap.hold, true, "a cast that never says ready is waited for, for a while");
  assert.equal(game.step(idle(1)).t, FAST_TICKS.trial, "and that wait is not the trial's time");
  const one = specFor(REGISTRY[0], game.journey.seed, 0, 0, TRIAL_LEVEL, 1).total + 1;
  for (let i = 0; i < one; i++) snap = game.step(idle(1));
  assert.equal(snap.ph, PHASE.TRIAL);
  assert.equal(snap.aux, 1, "second try");
  assert.equal(snap.ct, 0);
  assert.equal(snap.hold, true, "a later try opens with a moment to look");
  for (let i = one; i < FAST_TICKS.trial - 1; i++) snap = game.step(idle(1));
  assert.equal(snap.ph, PHASE.TRIAL);
  assert.equal(game.step(idle(1)).ph, PHASE.BRIEF);
});

test("a cast that has played the challenge skips the trial, also on the next street", () => {
  const game = build(1, LAB, seededRng(5));
  game.startRound();
  until(game, PHASE.TRIAL);
  until(game, PHASE.VERDICT, flawless(game));
  until(game, PHASE.KNOCK, flawless(game));
  let seen = false;
  while (game.phase !== PHASE.PLAY) { game.step(flawless(game)()); seen ||= game.phase === PHASE.TRIAL; }
  assert.equal(seen, false);

  const learned = game.learned.map((set) => [...set]);
  assert.deepEqual(learned, [[0]]);
  const next = build(1, { ...LAB, learned }, seededRng(6));
  next.startRound();
  while (next.phase !== PHASE.PLAY) { next.step(idle(1)); assert.notEqual(next.phase, PHASE.TRIAL); }
  const other = build(2, { ...LAB, learned }, seededRng(6));
  assert.deepEqual(other.learned.map((set) => set.size), [0, 0], "a party of another size starts fresh");
});

test("the brief counts down with three beeps and a go", () => {
  const game = build(1, LAB, seededRng(5));
  game.startRound();
  until(game, PHASE.BRIEF);
  const beeps = [];
  let snap;
  for (let i = 0; i < FAST_TICKS.brief; i++) {
    snap = game.step(idle(1));
    if (snap.beep) beeps.push(snap.t);
  }
  assert.deepEqual(beeps, [90, 60, 30]);
  assert.equal(snap.go, true);
  assert.equal(snap.ph, PHASE.PLAY);
});

// ---- the show: judging ------------------------------------------------------------

test("a flawless knock delights the neighbour and pays the cast", () => {
  const game = build(2, LAB, seededRng(5));
  game.startRound();
  until(game, PHASE.PICK);
  game.p[1] = { ...spots(0, 1)[0] };
  const snap = until(game, PHASE.VERDICT, flawless(game));
  assert.equal(snap.wow, true);
  assert.equal(snap.cheer, 255);
  assert.equal(snap.hm[0] & 3, MOOD.DELIGHTED);
  assert.deepEqual(game.scores, [SUPPORT.cheer, CHEER[MOOD.DELIGHTED]]);
  assert.deepEqual(game.journey.houses[0], { c: 0, l: 1, m: MOOD.DELIGHTED });
});

test("an idle cast leaves the neighbour grumpy, and the street goes on", () => {
  const game = build(1, LAB, seededRng(5));
  game.startRound();
  const snap = until(game, PHASE.VERDICT);
  assert.equal(snap.lost, true);
  assert.equal(snap.hm[0] & 3, MOOD.GRUMPY);
  assert.deepEqual(game.scores, [CHEER[MOOD.GRUMPY]]);
  until(game, PHASE.KNOCK);
  assert.equal(game.house, 1);
});

test("supporters who jingle on the pulse add a capped bonus", () => {
  const game = build(2, LAB, seededRng(5));
  game.startRound();
  until(game, PHASE.PICK);
  game.p[0] = { ...spots(0, 1)[0] };
  until(game, PHASE.PLAY);
  const jingled = [];
  while (game.phase === PHASE.PLAY) {
    const snap = game.step([0, { act: game.ct % BEAT === 0 ? 1 : 0 }]);
    if (snap.good.includes(1)) jingled.push(game.ct - 1);
  }
  assert.deepEqual(jingled.slice(0, 3), [0, BEAT, BEAT * 2]);
  assert.equal(game.bonus, Math.min(SUPPORT.cap, jingled.length * SUPPORT.step));
  assert.equal(game.scores[1], SUPPORT.cheer);
  assert.equal(game.cheer, Math.round(game.bonus * 255));
});

test("a challenge that must be finished scores nothing on a timeout", () => {
  const strict = {
    ...REGISTRY[0], id: "strict", timeout: "fail", length: "short",
    done: () => false, score: () => 1,
  };
  const game = new Show(1, { lab: { ids: ["strict"], fast: true } }, seededRng(5), [strict]);
  game.startRound();
  const snap = until(game, PHASE.VERDICT);
  assert.equal(snap.lost, true);
  assert.equal(snap.cheer, 0);
});

test("a player who left is never cast and never the star", () => {
  const game = build(3, LAB, seededRng(5));
  game.startRound();
  game.scores[0] = 99;
  game.disconnect(0);
  const snap = until(game, PHASE.PICK);
  assert.equal(snap.role[0], ROLE.GONE);
  assert.deepEqual(game.candidates(), [1, 2]);
  while (!game.roundOver) game.step(flawless(game)());
  assert.notEqual(game.winner(0), 0);
});

// ---- the journey --------------------------------------------------------------------

test("a street ends with a star caroller, and the journey moves to the next street", () => {
  const game = build(3, MET(3), seededRng(11));
  game.startRound();
  assert.equal(game.winner(0), -1, "no star while the street is being walked");
  while (!game.roundOver) game.step(flawless(game)());
  assert.equal(game.roundOver, true);
  assert.equal(game.journey.street, 1);
  assert.equal(game.journey.houses.length, HOUSES);
  assert.equal(game.winner(0), game.scores.indexOf(Math.max(...game.scores)));
});

test("a saved journey resumes at its next street, at the level its verdicts earned", () => {
  const first = build(2, MET(2), seededRng(11));
  playStreet(first, [1, 1]);
  const saved = JSON.parse(JSON.stringify(first.journey));
  const again = build(4, { journey: saved, ...MET(4) }, seededRng(999));
  again.startRound();
  const snap = until(again, PHASE.KNOCK, flawless(again));
  assert.equal(snap.seed, saved.seed);
  assert.equal(snap.street, 1);
  assert.equal(snap.lvl, levelFor(saved, 1));
  assert.equal(snap.lvl, 2);
});

test("earlier streets ride along in the snapshot, one house at a time", () => {
  const first = build(1, MET(1), seededRng(11));
  playStreet(first, [1]);
  const again = build(1, { journey: first.journey, ...MET(1) }, seededRng(1));
  again.startRound();
  const seen = new Map();
  for (let i = 0; i < 4 * HOUSES; i++) {
    const snap = again.step(idle(1));
    seen.set(snap.ji, { c: snap.jc, l: snap.jm >> 2, m: snap.jm & 3 });
  }
  assert.deepEqual([...seen.keys()].sort(), [0, 1, 2, 3]);
  assert.deepEqual(seen.get(2), first.journey.houses[2]);
  const fresh = build(1, MET(1), seededRng(1));
  fresh.startRound();
  assert.equal(fresh.step(idle(1)).ji, NO_CHALLENGE);
});

test("a damaged save is refused, and a refused save starts a new neighbourhood", () => {
  assert.equal(sanitize(null), null);
  assert.equal(sanitize({ v: 99, seed: 1, street: 0, houses: [] }), null);
  assert.equal(sanitize({ v: 1, seed: -4, street: 0, houses: [] }), null);
  const patched = sanitize({ v: 1, seed: 7, street: 1, houses: [{ c: 0, l: 2, m: 3 }, "junk"] });
  assert.equal(patched.houses.length, HOUSES);
  assert.deepEqual(patched.houses[1], { c: 0, l: 1, m: MOOD.NONE });
  const game = build(1, { journey: { v: 1, seed: "x" } }, seededRng(3));
  assert.deepEqual(game.journey.houses, []);
  assert.equal(game.journey.street, 0);
});

test("the journey deals every kind before any comes again, and skips kinds the party has no kit for", () => {
  const kits = [0, 1, 2, 0];
  // Plays `houses` houses; `kitAt(i)` is the party's kit at house i.
  const deal = (seed, houses, kitAt) => {
    const journey = newJourney(seed);
    for (let i = 0; i < houses; i++) journey.houses.push({ c: challengeFor(journey, kits, kitAt(i)), l: 1, m: MOOD.GRUMPY });
    return journey.houses.map((h) => h.c);
  };
  const noKit = deal(42, 4, () => 0);
  assert.ok(noKit.every((index) => kits[index] === 0), `picked ${noKit}`);
  assert.ok(noKit.every((index, i) => i === 0 || index !== noKit[i - 1]), "two playable kinds alternate");
  const all = deal(42, 8, () => 7);
  assert.equal(new Set(all.slice(0, 4)).size, 4);
  assert.equal(new Set(all.slice(4)).size, 4, "the second lap is whole too");
  assert.notEqual(all[3], all[4], "no kind twice in a row where two laps meet");
  assert.notDeepEqual(deal(42, 4, () => 7), deal(43, 4, () => 7), "another neighbourhood, another order");
  const late = deal(42, 4, (i) => (i < 2 ? 0 : 7));
  assert.equal(new Set(late).size, 4, "a camera turned on mid-street brings the kinds not yet met, and repeats none");
});

test("the lab plays the chosen challenge with no walk", () => {
  const game = build(2, { lab: { ids: ["doorbell"], level: 3, fast: true } }, seededRng(5));
  game.startRound();
  const snap = game.step(idle(2));
  assert.equal(snap.ph, PHASE.KNOCK);
  assert.equal(snap.lvl, 3);
  assert.equal(snap.t, FAST_TICKS.knock);
});

test("the intent declares the walk, the button, the kit, ready and six signal slots", () => {
  assert.deepEqual(Object.keys(INTENT), ["mx", "my", "act", "kit", "ready", "s0", "s1", "s2", "s3", "s4", "s5"]);
  assert.deepEqual(toIntent(REGISTRY[0], { act: 1 }), { act: 1 });
});

test("the host's carollers glide between two ticks, and a move to another place is shown at once", () => {
  const glide = createGlide();
  assert.deepEqual(glide.at(1, [100], [400], 0.5), { x: [100], y: [400] }, "the first tick has nothing to glide from");
  assert.deepEqual(glide.at(2, [106], [400], 0), { x: [100], y: [400] });
  assert.deepEqual(glide.at(2, [106], [400], 0.5), { x: [103], y: [400] });
  assert.deepEqual(glide.at(2, [106], [400], 1), { x: [106], y: [400] });
  assert.deepEqual(glide.at(3, [112], [404], 0.25), { x: [107.5], y: [401] }, "the next tick carries on from where the last one ended");
  assert.deepEqual(glide.at(4, [900], [404], 0.1), { x: [900], y: [404] }, "lined up at a door: no slide across the street");
  glide.reset();
  assert.deepEqual(glide.at(5, [140], [400], 0.9), { x: [140], y: [400] });
});
