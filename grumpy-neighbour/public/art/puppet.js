// The caroller: a pure function of its parameters.
// pose.armL and pose.armR are radians: 0 hangs down, PI / 2 points out, PI points up.
import { DARK, INK, SKIN, shade } from "./theme.js";

export function puppet(surface, layer, { x, y, colour, pose = {}, me = false, dim = false, time = 0 }) {
  const bob = pose.bob ?? 0;
  const top = y - 46 - bob;
  const alpha = dim ? 0.45 : 1;
  const deep = shade(colour, -0.28);
  surface.ellipse(layer, { x, y: y + 2, rx: 19 - Math.min(6, bob * 0.3), ry: 5, colour: "rgba(10, 16, 40, 0.28)" });
  if (me) surface.ellipse(layer, { x, y: y + 2, rx: 26, ry: 9, colour: INK, stroke: 3, alpha: 0.95 });

  // Legs and boots.
  const step = pose.walk ? Math.sin(time * 14) * 5 : 0;
  for (const side of [-1, 1]) {
    const fx = x + side * 6 + side * step;
    const lift = pose.walk ? Math.max(0, side * Math.cos(time * 14)) * 3 : 0;
    surface.trail(layer, { x: x + side * 6, y: y - 16 - bob }, { x: fx, y: y - 3 - lift - bob }, { colour: "#2b2f45", width: 7, alpha });
    surface.ellipse(layer, { x: fx + 2, y: y - 2 - lift - bob, rx: 7, ry: 4, colour: DARK, alpha });
  }

  // Arms with mittens, behind the coat.
  const arm = (side, angle = 0.25) => {
    const sx = x + side * 13;
    const sy = top + 9;
    const hx = sx + side * Math.sin(angle) * 21;
    const hy = sy + Math.cos(angle) * 21;
    surface.trail(layer, { x: sx, y: sy }, { x: hx, y: hy }, { colour: deep, width: 8, alpha });
    surface.disc(layer, { x: hx, y: hy, r: 5, colour: INK, alpha });
  };
  arm(-1, pose.armL);
  arm(1, pose.armR);

  // Coat, its trim and buttons, a scarf.
  surface.box(layer, { x: x - 14, y: top, w: 28, h: 34, radius: 10, colour, alpha });
  surface.box(layer, { x: x - 16, y: top + 27, w: 32, h: 8, radius: 4, colour: INK, alpha });
  surface.disc(layer, { x, y: top + 14, r: 1.8, colour: deep, alpha });
  surface.disc(layer, { x, y: top + 21, r: 1.8, colour: deep, alpha });
  surface.box(layer, { x: x + 4, y: top + 1, w: 7, h: 15, radius: 3, colour: deep, alpha });
  surface.box(layer, { x: x - 12, y: top - 3, w: 24, h: 8, radius: 4, colour: deep, alpha });

  // Head, and a bobble hat.
  surface.disc(layer, { x, y: top - 12, r: 13, colour: SKIN, alpha });
  surface.disc(layer, { x: x - 8, y: top - 8, r: 2.8, colour: "#f08f8a", alpha: 0.65 * alpha });
  surface.disc(layer, { x: x + 8, y: top - 8, r: 2.8, colour: "#f08f8a", alpha: 0.65 * alpha });
  surface.disc(layer, { x: x - 5, y: top - 12, r: 1.9, colour: DARK });
  surface.disc(layer, { x: x + 5, y: top - 12, r: 1.9, colour: DARK });
  const mouth = pose.mouth ?? 0;
  surface.ellipse(layer, { x, y: top - 5, rx: 4, ry: 1.2 + mouth * 4, colour: "#7a2f3b" });
  surface.poly(layer, { points: [{ x: x - 13, y: top - 18 }, { x: x + 5, y: top - 40 }, { x: x + 13, y: top - 18 }], colour, alpha });
  surface.box(layer, { x: x - 15, y: top - 23, w: 30, h: 8, radius: 4, colour: INK, alpha });
  surface.disc(layer, { x: x + 6, y: top - 41, r: 5, colour: INK, alpha });

  if (me) surface.poly(layer, { points: [{ x: x - 8, y: top - 60 }, { x: x + 8, y: top - 60 }, { x, y: top - 49 }], colour: INK, glow: { colour: "rgba(8, 12, 28, 0.8)", blur: 6 } });
}
