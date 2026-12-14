// Ho Ho Ho: laugh out loud while the lights are on, hush while they are off. The microphone gives a loudness.
import { onoffChallenge } from "../../kit/mechanics/onoff.js";

export default onoffChallenge({
  id: "hohoho",
  category: "voice",
  verb: "Laugh on cue",
  cast: 1,
  scales: true,
  sensors: ["level"],
  length: "short",
  timeout: "score",
  signal: "loud",
  // By level; level 0 is the trial.
  table: [
    { count: 3, min: 40, max: 40, lead: 30, grace: 10 },
    { count: 5, min: 45, max: 60, lead: 30, grace: 10 },
    { count: 7, min: 35, max: 50, lead: 30, grace: 8 },
    { count: 9, min: 25, max: 40, lead: 30, grace: 7 },
  ],
});
