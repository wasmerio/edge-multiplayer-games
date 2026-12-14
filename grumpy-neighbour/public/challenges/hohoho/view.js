// Ho Ho Ho, browser half.
import { onoffView } from "../../kit/mechanics/onoff-view.js";

export default onoffView({
  id: "hohoho",
  name: "Ho Ho Ho",
  hint: "I have not laughed since the lights went out.",
  how: "Laugh out loud while the lane is gold. Hush while it is dark.",
  button: "HO HO",
  sensor: "level",
  words: {
    title: "Ho Ho Ho", measure: "how loud you are", verb: "laugh",
    on: "LOUD", off: "HUSH", signOn: "HO HO HO!", signOff: "shhh…",
    rule: "Gold on the lane means laugh. Dark means hush.",
    sayOn: "Laugh out loud!", sayOff: "Hush: not a sound",
    holdOn: "Hold to laugh out loud", holdOff: "Let go: hush",
  },
  // The louder, the wider the mouth; a real laugh shakes the whole caroller.
  pose: (level, time) => ({
    mouth: Math.min(1, level * 1.6),
    bob: level > 0.5 ? Math.abs(Math.sin(time * 18)) * 7 : 0,
    armL: 0.25 + level * 0.9,
    armR: 0.25 + level * 0.9,
  }),
});
