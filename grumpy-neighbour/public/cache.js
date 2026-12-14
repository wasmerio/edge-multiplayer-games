// Saved neighbourhoods. Every peer keeps its own copy in this browser, rebuilt from snapshots alone;
// whoever creates a room from a copy hosts it. There is no server storage.
import { NO_CHALLENGE } from "./show/rules.js";
import { HOUSES, SAVE_VERSION, GEN_VERSION, sanitize, stars } from "./world/journey.js";
import { neighbourhoodName } from "./world/looks.js";

const KEY = "grumpy-neighbour:journeys:v1";
const KEEP = 12;

const same = (a, b) => a && b && a.c === b.c && a.l === b.l && a.m === b.m;
// True when `older` is the start of `newer`: the newer save replaces it.
const extends_ = (newer, older) => {
  if (older.seed !== newer.seed || older.street > newer.street) return false;
  for (let i = 0; i < older.street * HOUSES; i++) if (!same(older.houses[i], newer.houses[i])) return false;
  return true;
};

export function createStore(storage) {
  const read = () => {
    try {
      const raw = JSON.parse(storage?.getItem(KEY) ?? "[]");
      return Array.isArray(raw) ? raw.filter((entry) => entry && typeof entry.id === "string" && sanitize(entry.journey)) : [];
    } catch { return []; }
  };
  const write = (entries) => { try { storage?.setItem(KEY, JSON.stringify(entries)); } catch { /* a full or blocked store only loses the save */ } };
  let chosen = null;
  let live = null;

  return {
    list: () => read().sort((a, b) => b.savedAt - a.savedAt).map((entry) => ({ ...entry, journey: sanitize(entry.journey), stars: stars(sanitize(entry.journey)) })),
    choose(id) { chosen = id || null; },
    chosen: () => chosen,
    // The saved journey picked in the lobby, for the first street this page hosts.
    resume() {
      const entry = read().find((each) => each.id === chosen);
      return entry ? sanitize(entry.journey) : null;
    },
    live: () => live?.journey ?? null,
    // Called with the snapshot on screen. Writes a save when something a save holds has changed.
    track(snap, { party = [], host = "", now = 0 } = {}) {
      if (!snap) return false;
      if (!live || live.journey.seed !== snap.seed) {
        const from = read().find((entry) => entry.id === chosen && entry.journey.seed === snap.seed);
        live = {
          id: from?.id ?? `${snap.seed.toString(36)}-${now.toString(36)}`,
          journey: { v: SAVE_VERSION, gen: GEN_VERSION, seed: snap.seed, street: 0, houses: from ? [...from.journey.houses] : [] },
          sig: "",
        };
      }
      const journey = live.journey;
      if (snap.ji !== NO_CHALLENGE) journey.houses[snap.ji] = { c: snap.jc, l: snap.jm >> 2, m: snap.jm & 3 };
      snap.hm.forEach((packed, i) => {
        if (packed & 3) journey.houses[snap.street * HOUSES + i] = { c: snap.hc[i], l: packed >> 2, m: packed & 3 };
      });
      journey.street = snap.over ? snap.street + 1 : snap.street;
      // Earlier streets arrive one house at a time: wait for all of them before the first write.
      for (let i = 0; i < snap.street * HOUSES; i++) if (!journey.houses[i]) return false;
      const sig = `${journey.street}|${Array.from(journey.houses, (h) => (h ? `${h.c}.${h.l}.${h.m}` : "-")).join(",")}`;
      if (sig === live.sig) return false;
      live.sig = sig;
      const entry = {
        id: live.id, name: neighbourhoodName(journey.seed), savedAt: now, party, host,
        journey: { ...journey, houses: Array.from(journey.houses, (h) => h ?? null) },
      };
      const kept = read().filter((each) => each.id !== entry.id && !extends_(entry.journey, each.journey));
      write([entry, ...kept].sort((a, b) => b.savedAt - a.savedAt).slice(0, KEEP));
      return true;
    },
  };
}
