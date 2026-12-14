// Grumpy Neighbour: walk the street as a team and cheer up every grumpy neighbour.
// Headless and thin: the phase machine is show/rules.js, the street is world/, a challenge is challenges/<id>/rules.js.
import { Show } from "./show/rules.js";
import { VIEW } from "./world/street.js";

export { SNAPSHOT, INTENT, PHASE, ROLE, TICKS, FAST_TICKS, TRIAL_LEVEL, TRIAL_PASS, TICK_HZ, BEAT, CHEER, SUPPORT, NO_CHALLENGE, specFor } from "./show/rules.js";
export { REGISTRY } from "./challenges/index.js";
export { KIT, LENGTH, SLOTS, kitOf } from "./challenges/contract.js";
export { HOUSES, MOOD, HAPPY_AT, DELIGHTED_AT, newJourney, sanitize, stars } from "./world/journey.js";
export { STREET, LENGTH as STREET_LENGTH, gateX, spots } from "./world/street.js";
export { stream } from "./kit/rng.js";

// One board for every party size: the camera moves, the board does not grow.
// The board before the page has measured its screen: the view then fits it to the window.
export const ARENA = () => ({ w: VIEW.w * 2, h: VIEW.h * 2 });

// opts.journey resumes a saved neighbourhood; opts.lab plays chosen challenges with no walk.
export class Game extends Show {
  constructor(playerCount, opts, rng) {
    super(playerCount, opts, rng);
  }
}
