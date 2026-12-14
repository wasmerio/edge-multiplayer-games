// One by One, browser half: the lane fills as the party counts, a lamp per player shows who may press next.
import { live } from "../../kit/panel.js";
import { GOLD, INK, WARM } from "../../art/theme.js";
import { lamps, lane, sign, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";

export default {
  id: "one-by-one",
  name: "One by One",
  hint: () => "Count up for me. One at a time, no talking over each other.",
  how: "Count up together: one press each, never at the same moment. A dark lamp has to wait. When a cat paw is up, wait for it.",
  button: "COUNT",

  mount(io) {
    const line = live("line tally");
    io.panel.replaceChildren(line.node);
    const performs = io.role === "cast";
    const hidden = io.spec.level === 3;

    let seen = 0;
    let raised = -9;
    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        if (shared.count > seen && !hold) raised = time;
        seen = shared.count;
        const poses = {};
        for (const [i, member] of cast.entries()) {
          const up = time - raised < 0.4 && shared.last === i + 1;
          const shout = !hold && shared.clash < 18;
          poses[member.seat] = { armL: shout || up ? -2.6 : 0.3, armR: shout ? -2.6 : 0.3, bob: up ? 0.6 : 0, mouth: shout ? 1 : 0 };
        }
        const me = mine ? cast.indexOf(mine) : -1;
        const gone = me >= 0 && !hidden && mine.slots.gone === 1;
        const dark = me >= 0 && shared.dark === me + 1;
        const clash = !hold && shared.clash < 18;
        const paw = shared.paw > 0;
        line.set(`${shared.count} of ${io.spec.target}${hidden ? " · lamps hidden" : ""}`);

        lane(surface, layer, { label: "COUNT", colour: GOLD });
        if (shared.count > 0) stretch(surface, layer, { from: 0, to: shared.count / io.spec.target, colour: clash ? MISS : GOLD });
        lamps(surface, layer, { cast, lit: (member) => hidden || (member.slots.gone === 0 && shared.dark !== cast.indexOf(member) + 1) });
        if (shared.cat) {
          surface.disc(layer, { x: 600, y: 200, r: paw ? 20 + Math.sin(time * 14) * 2 : 14, colour: paw ? WARM : INK, alpha: shared.cat === 2 ? 0.35 : 1 });
          surface.text(layer, { x: 600, y: 232, value: paw ? "PAW UP" : "CAT", size: 14, weight: 800, align: "center", baseline: "top", colour: paw ? WARM : INK });
        }

        const big = clash ? "CLASH!" : String(shared.count);
        if (hold) {
          sign(surface, layer, { text: "0", colour: INK });
          return { say: `Count to ${io.spec.target}: one press each, never together`, poses };
        }
        const wait = !performs || me < 0 || gone || dark || paw;
        sign(surface, layer, { text: big, colour: clash ? MISS : wait ? INK : GOLD, loud: !wait && !clash, time });
        if (!performs) return { say: "They count one by one", poses };
        if (clash) return { key: "act", say: "Clash! Wait a moment, then try again", poses };
        if (gone) return { key: "act", say: cast.length > 2 ? "You have counted: let the others go" : "You have counted: wait for the cat", poses };
        if (dark) return { key: "act", say: "Your lamp is dark: someone else goes", poses };
        if (paw) return { key: "act", say: "The cat is about to count: wait", poses };
        return { key: "act", say: "Press to count the next number", now: true, poses };
      },
      unmount() {},
    };
  },
};
