// Statues: everyone dances while the music plays and freezes when it stops. The camera gives a motion level.
import { onoffChallenge } from "../../kit/mechanics/onoff.js";

export default onoffChallenge({
  id: "statues",
  category: "body",
  verb: "Dance, then freeze",
  cast: "all",
  sensors: ["motion"],
  length: "short",
  timeout: "score",
  signal: "motion",
  // By level; level 0 is the trial.
  table: [
    { count: 3, min: 45, max: 45, lead: 30, grace: 12 },
    { count: 5, min: 50, max: 65, lead: 30, grace: 12 },
    { count: 6, min: 40, max: 55, lead: 30, grace: 10 },
    { count: 8, min: 30, max: 45, lead: 30, grace: 9 },
  ],
});
