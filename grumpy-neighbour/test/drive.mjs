// Runs one challenge's rules alone, the way the show feeds them: named inputs, press edges, a time limit.
import { LENGTH, PLAYER_MAX, SHARED_MAX, SIGNAL_MAX } from "../public/challenges/contract.js";
import { TICK_HZ, specFor } from "../public/show/rules.js";

export function drive(def, { level = 1, cast = 1, seed = 1, player = () => ({}) }) {
  const spec = specFor(def, seed, 0, 0, level, cast);
  const state = def.start(spec, cast);
  const limit = LENGTH[def.length] * TICK_HZ;
  const held = new Array(cast).fill(false);
  const seen = { names: new Set(), problems: [], good: 0, bad: 0, beats: 0 };
  let ticks = 0;
  let finished = false;
  while (ticks < limit && !finished) {
    const input = held.map((was, j) => {
      const named = player(spec, ticks, j) || {};
      const act = (named.act || 0) > 0;
      held[j] = act;
      const entry = { act, tap: act && !was };
      for (const name of def.signals) {
        entry[name] = named[name] || 0;
        if (!Number.isInteger(entry[name]) || entry[name] < 0 || entry[name] > SIGNAL_MAX) seen.problems.push(`signal ${name}=${entry[name]}`);
      }
      return entry;
    });
    def.step(state, spec, input, ticks);
    const out = {
      shared: {}, player: held.map(() => ({})),
      good: () => { seen.good += 1; }, bad: () => { seen.bad += 1; }, beat: () => { seen.beats += 1; },
    };
    def.publish(state, out);
    for (const [name, value] of Object.entries(out.shared)) {
      if (!def.shared.includes(name)) seen.problems.push(`undeclared shared slot ${name}`);
      if (!Number.isInteger(value) || value < 0 || value > SHARED_MAX) seen.problems.push(`shared ${name}=${value}`);
    }
    out.player.forEach((row) => {
      for (const [name, value] of Object.entries(row)) {
        if (!def.player.includes(name)) seen.problems.push(`undeclared player slot ${name}`);
        if (!Number.isInteger(value) || value < 0 || value > PLAYER_MAX) seen.problems.push(`player ${name}=${value}`);
      }
    });
    const score = def.score(state, spec);
    if (!(score >= 0 && score <= 1)) seen.problems.push(`score ${score} at tick ${ticks}`);
    ticks += 1;
    finished = def.done(state, spec) === true;
  }
  const score = !finished && def.timeout === "fail" ? 0 : def.score(state, spec);
  return { spec, score, ticks, finished, limit, ...seen };
}
