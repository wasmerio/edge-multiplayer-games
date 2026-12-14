// The title scene behind the lobby: one grumpy house on the street, painted once per window size.
import { house } from "../art/house.js";
import { puppet } from "../art/puppet.js";
import { fir, lamp, sky, snowman } from "../art/scenery.js";
import { PALETTE } from "../art/theme.js";
import { STREET, VIEW } from "./street.js";
import { HORIZON } from "./view.js";

const GATE = 2000;
const LOOK = { wall: "#6b5a86", roof: "#263653", door: "#b3413f", name: "", number: 12 };

// `focus`: where the house stands across the screen, 0 to 1. `open`: the left of the street stays clear for the sheet.
export function paintTitle(stage, { seed = 12, focus = 0.7, open = true } = {}) {
  const view = stage.view();
  const surface = stage.surface;
  stage.begin({ sky: [0, 0], scene: [0, view.top] });
  try {
    surface.clear("sky");
    sky(surface, "sky", { seed, view, horizon: HORIZON, floor: VIEW.h });
    stage.camera(GATE - view.w * focus);
    stage.add(0, (s, l) => s.box(l, { x: stage.cam() - 20, y: STREET.top - 6, w: view.w + 40, h: STREET.bottom - STREET.top + 26, colour: "rgba(132, 151, 187, 0.2)" }));
    for (const [dx, size] of [[-262, 1.05], [-420, 0.8], [300, 1.25], [452, 0.8], [640, 1.4], [840, 0.95], [1010, 1.2], [1230, 0.9]]) {
      if (dx > 0 || !open) stage.add(4, (s, l) => fir(s, l, { x: GATE + dx, y: HORIZON + 6, size }));
    }
    stage.add(5, (s, l) => lamp(s, l, { x: GATE + 196, y: HORIZON + 8 }));
    stage.add(6, (s, l) => snowman(s, l, { x: GATE + 372, y: HORIZON + 18 }));
    stage.add(10, (s, l) => house(s, l, { x: GATE, look: LOOK, mood: 0 }));
    // Three carollers at the door: one rings, one waves, one is not so sure.
    const party = [
      { x: GATE - 6, y: STREET.top + 14, pose: { armR: 2.4 } },
      { x: GATE - 62, y: STREET.top + 34, pose: { armL: 2.6, mouth: 0.8, bob: 3 } },
      { x: GATE + 58, y: STREET.top + 40, pose: {} },
    ];
    party.forEach((each, i) => stage.add(100 + each.y, (s, l) => puppet(s, l, { ...each, colour: PALETTE[i] })));
    stage.flush();
  } finally {
    stage.end();
  }
}
