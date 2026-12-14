// The journey record: what happened at every visited house. It is what a save holds and what a fork copies.
import { stream } from "../kit/rng.js";

export const SAVE_VERSION = 1;
export const GEN_VERSION = 1;
export const HOUSES = 4;
export const MAX_STREETS = 60;
export const MOOD = { NONE: 0, GRUMPY: 1, HAPPY: 2, DELIGHTED: 3 };
export const HAPPY_AT = 0.5;
export const DELIGHTED_AT = 0.9;

export const newJourney = (seed) => ({ v: SAVE_VERSION, gen: GEN_VERSION, seed: seed >>> 0, street: 0, houses: [] });

export const verdict = (score) => (score >= DELIGHTED_AT ? MOOD.DELIGHTED : score >= HAPPY_AT ? MOOD.HAPPY : MOOD.GRUMPY);

const whole = (value, lo, hi) => Number.isInteger(value) && value >= lo && value <= hi;

// A record from a cache or another player is untrusted input: keep what is well formed, or nothing.
export function sanitize(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== SAVE_VERSION) return null;
  if (!whole(raw.seed, 0, 0xffffffff) || !whole(raw.street, 0, MAX_STREETS - 1) || !Array.isArray(raw.houses)) return null;
  const houses = [];
  for (let i = 0; i < raw.street * HOUSES; i++) {
    const h = raw.houses[i];
    houses.push(h && whole(h.c, 0, 254) && whole(h.l, 1, 3) && whole(h.m, 0, 3) ? { c: h.c, l: h.l, m: h.m } : { c: 0, l: 1, m: MOOD.NONE });
  }
  return { v: SAVE_VERSION, gen: whole(raw.gen, 1, 255) ? raw.gen : GEN_VERSION, seed: raw.seed, street: raw.street, houses };
}

// The level of the next house: it rises with the streets and follows the last three verdicts.
export function levelFor(journey, street) {
  const recent = journey.houses.filter((h) => h && h.m !== MOOD.NONE).slice(-3);
  const grumpy = recent.filter((h) => h.m === MOOD.GRUMPY).length;
  const delighted = recent.filter((h) => h.m === MOOD.DELIGHTED).length;
  const base = 1 + Math.floor(street / 2);
  return Math.max(1, Math.min(3, base + (delighted >= 2 ? 1 : 0) - (grumpy >= 2 ? 1 : 0)));
}

// The challenge of the next house: the first kind of this lap's shuffle that the party can play and has not met in the lap.
export function challengeFor(journey, kits, partyKit) {
  const all = kits.map((_, index) => index);
  const fits = all.filter((index) => (kits[index] & ~partyKit) === 0);
  const playable = new Set(fits.length ? fits : all);
  // The record says where the deal stands: a kind that comes again opened a new lap.
  let lap = 0;
  let met = new Set();
  let last = -1;
  for (const h of journey.houses) {
    if (!h || h.m === MOOD.NONE) continue;
    if (met.has(h.c)) { lap += 1; met = new Set(); }
    met.add(h.c);
    last = h.c;
  }
  const deal = (n, skip) => stream(journey.seed, `lap:${n}:bag`).shuffle([...all]).find((index) => playable.has(index) && !skip.has(index));
  // A lap with nothing left gives way to the next, which does not open with the kind just played.
  return deal(lap, met) ?? deal(lap + 1, new Set(playable.size > 1 ? [last] : [])) ?? 0;
}

export const stars = (journey) => journey.houses.reduce((sum, h) => sum + (h?.m === MOOD.DELIGHTED ? 2 : h?.m === MOOD.HAPPY ? 1 : 0), 0);
