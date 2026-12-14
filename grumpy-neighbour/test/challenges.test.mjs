// One contract for every registered challenge. A new challenge is covered by adding it to the registry.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { REGISTRY } from "../public/challenges/index.js";
import { validate } from "../public/challenges/contract.js";
import { MOOD, verdict } from "../public/world/journey.js";
import { TICKS, TRIAL_LEVEL, TRIAL_PASS, specFor } from "../public/show/rules.js";
import { drive } from "./drive.mjs";

const LEVELS = [1, 2, 3];
const CASTS = [1, 2, 8];
const SEEDS = [1, 77, 4242];
const IMPURE = /\bMath\.random\b|\bDate\b|\bsetTimeout\b|\bsetInterval\b|\bdocument\b|\bwindow\b|\bglobalThis\b|\bperformance\b|\bnavigator\b|\bfetch\b/;

test("ids are unique, and the registry only grows at its end", () => {
  const ids = REGISTRY.map((def) => def.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids[0], "doorbell");
});

test("the rules half of every shared mechanic is pure", () => {
  const dir = new URL("../public/kit/mechanics/", import.meta.url);
  for (const name of fs.readdirSync(dir).filter((file) => !file.endsWith("-view.js"))) {
    assert.equal(fs.readFileSync(new URL(name, dir), "utf8").match(IMPURE)?.[0], undefined, name);
  }
});

test("every challenge has a browser half, and it is registered", () => {
  const views = fs.readFileSync(new URL("../public/challenges/views.js", import.meta.url), "utf8");
  for (const def of REGISTRY) {
    assert.ok(fs.existsSync(new URL(`../public/challenges/${def.id}/view.js`, import.meta.url)), def.id);
    assert.ok(views.includes(`import("./${def.id}/view.js")`), `${def.id} is missing in views.js`);
  }
});

for (const def of REGISTRY) {
  const sizes = def.cast === "all" || def.scales ? CASTS : [def.cast];

  test(`${def.id}: declares the contract`, () => {
    assert.equal(validate(def), def);
  });

  test(`${def.id}: rules.js is pure`, () => {
    const source = fs.readFileSync(new URL(`../public/challenges/${def.id}/rules.js`, import.meta.url), "utf8");
    assert.equal(source.match(IMPURE)?.[0], undefined);
  });

  test(`${def.id}: the trial is short, a flawless player passes it at once, and an idle one does not`, () => {
    for (const cast of sizes) for (const seed of SEEDS) {
      const run = drive(def, { level: TRIAL_LEVEL, cast, seed, player: def.perfect });
      assert.deepEqual(run.problems, []);
      assert.ok(run.finished, "the trial ends by itself");
      assert.ok(run.score >= TRIAL_PASS, `cast ${cast} seed ${seed}: score ${run.score}`);
      assert.ok(run.ticks * 3 <= TICKS.trial, `${run.ticks} ticks: three tries must fit the trial`);
      assert.ok(drive(def, { level: TRIAL_LEVEL, cast, seed }).score < TRIAL_PASS);
    }
  });

  test(`${def.id}: one seed builds one instance`, () => {
    for (const level of LEVELS) {
      assert.deepEqual(specFor(def, 9, 1, 2, level, 1), specFor(def, 9, 1, 2, level, 1));
    }
    assert.notDeepEqual(specFor(def, 9, 1, 2, 1, 1), specFor(def, 10, 1, 2, 1, 1));
  });

  test(`${def.id}: a flawless player delights the neighbour, at every level and cast size`, () => {
    for (const level of LEVELS) for (const cast of sizes) for (const seed of SEEDS) {
      const run = drive(def, { level, cast, seed, player: def.perfect });
      assert.deepEqual(run.problems, [], `level ${level} cast ${cast} seed ${seed}`);
      assert.equal(verdict(run.score), MOOD.DELIGHTED, `level ${level} cast ${cast} seed ${seed}: score ${run.score}`);
      assert.ok(run.ticks <= run.limit);
    }
  });

  test(`${def.id}: a player who does nothing leaves the neighbour grumpy`, () => {
    for (const level of LEVELS) for (const cast of sizes) {
      const run = drive(def, { level, cast, seed: 5 });
      assert.deepEqual(run.problems, []);
      assert.equal(verdict(run.score), MOOD.GRUMPY, `level ${level} cast ${cast}: score ${run.score}`);
    }
  });

  test(`${def.id}: mashing the button is not a strategy`, () => {
    const run = drive(def, { level: 2, cast: 1, seed: 5, player: (spec, tick) => ({ act: tick % 2 }) });
    assert.deepEqual(run.problems, []);
    assert.notEqual(verdict(run.score), MOOD.DELIGHTED, `score ${run.score}`);
  });
}
