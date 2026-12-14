// Statues, browser half.
import { onoffView } from "../../kit/mechanics/onoff-view.js";

export default onoffView({
  id: "statues",
  name: "Statues",
  hint: "I only like a dance I can stop.",
  how: "Dance in front of your camera while the lane is gold. Freeze while it is dark.",
  button: "DANCE",
  sensor: "motion",
  words: {
    title: "Statues", measure: "how much you move", verb: "dance",
    on: "DANCE", off: "FREEZE", signOn: "DANCE!", signOff: "FREEZE!",
    rule: "Gold on the lane means dance. Dark means freeze.",
    sayOn: "Dance: wave your arms!", sayOff: "Freeze like a statue",
    holdOn: "Hold to dance", holdOff: "Let go: freeze",
  },
  // Moving makes the caroller dance; still makes it a statue.
  pose: (level, time) => (level < 0.25 ? { armL: 0.25, armR: 0.25, bob: 0 } : {
    armL: 2.0 + Math.sin(time * 11) * 0.9 * level,
    armR: 2.0 + Math.cos(time * 9) * 0.9 * level,
    bob: Math.abs(Math.sin(time * 10)) * 12 * level,
    walk: true,
    mouth: 0.5,
  }),
});
