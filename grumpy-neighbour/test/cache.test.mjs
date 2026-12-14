// Saved neighbourhoods: every peer rebuilds the journey from snapshots alone and can host it later.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../public/cache.js";
import { HOUSES, sanitize, stars } from "../public/game.js";
import { seededRng } from "../../engine/rng.js";
import { build, playStreet } from "./reference.mjs";

function memory() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); } };
}

// Plays one street and shows every snapshot to the stores, as draw() does on each peer.
function watch(game, stores, now) {
  let writes = 0;
  playStreet(game, [1, 1], undefined, (snap) => {
    for (const store of stores) writes += store.track(snap, { party: ["Ann", "Bo"], host: "Ann", now }) ? 1 : 0;
  });
  return writes;
}

test("a peer saves the street it watched, and can host the next one from it", () => {
  const guest = createStore(memory());
  const game = build(2, {}, seededRng(21));
  const writes = watch(game, [guest], 1000);
  assert.ok(writes >= HOUSES && writes <= HOUSES + 2, `${writes} writes for one street`);

  const [save] = guest.list();
  assert.equal(guest.list().length, 1);
  assert.deepEqual(save.journey, sanitize(JSON.parse(JSON.stringify(game.journey))));
  assert.equal(save.stars, stars(game.journey));
  assert.deepEqual(save.party, ["Ann", "Bo"]);

  guest.choose(save.id);
  const fork = build(3, { journey: guest.resume() }, seededRng(5));
  assert.equal(fork.journey.seed, game.journey.seed);
  assert.equal(fork.journey.street, 1);
});

test("a player who joins on a later street still ends up with the whole journey", () => {
  const first = build(2, {}, seededRng(21));
  playStreet(first, [1, 1]);
  const late = createStore(memory());
  const second = build(2, { journey: first.journey }, seededRng(8));
  watch(second, [late], 2000);
  const [save] = late.list();
  assert.equal(save.journey.street, 2);
  assert.deepEqual(save.journey.houses.slice(0, HOUSES), first.journey.houses);
  assert.deepEqual(save.journey, sanitize(JSON.parse(JSON.stringify(second.journey))));
});

test("carrying a save on replaces it; a different neighbourhood is kept beside it", () => {
  const storage = memory();
  const store = createStore(storage);
  const game = build(1, {}, seededRng(21));
  watch(game, [store], 1000);
  const id = store.list()[0].id;

  const later = createStore(storage);
  later.choose(id);
  const next = build(1, { journey: later.resume() }, seededRng(9));
  watch(next, [later], 2000);
  assert.equal(later.list().length, 1);
  assert.equal(later.list()[0].id, id);
  assert.equal(later.list()[0].journey.street, 2);

  const other = createStore(storage);
  watch(build(1, {}, seededRng(77)), [other], 3000);
  assert.deepEqual(other.list().map((save) => save.journey.street), [1, 2]);
});

test("a broken or blocked store never throws", () => {
  const broken = createStore({ getItem: () => "{not json", setItem: () => { throw new Error("full"); } });
  assert.deepEqual(broken.list(), []);
  assert.equal(broken.resume(), null);
  watch(build(1, {}, seededRng(3)), [broken], 1);
  assert.equal(createStore(null).resume(), null);
});
