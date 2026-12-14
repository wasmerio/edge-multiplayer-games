// The stage: fits the scene to the screen in street units, and holds a camera and a depth-sorted display list.
const MAX_SIDE = 2560;
const MIN_TEXT = 10;
const SHAPES = ["disc", "box", "ellipse", "poly", "arc"];

// `frame` is the part of the scene every screen shows in full; `maxDensity` caps device pixels per CSS pixel.
export function createStage(surface, { frame, scene, maxDensity = 2 }) {
  const items = [];
  let cam = 0;
  let open = [];
  const view = { w: frame.w, h: frame.h, top: 0, pad: 0, unit: 1, zoom: 1 };
  const raw = (layer) => surface.canvas(layer).getContext("2d");
  // A canvas transform does not scale a shadow.
  const lit = (o) => (o?.glow ? { ...o, glow: { ...o.glow, blur: (o.glow.blur ?? 12) * view.zoom, x: (o.glow.x ?? 0) * view.zoom, y: (o.glow.y ?? 0) * view.zoom } } : o);

  // The engine's surface, in street units.
  const lens = {
    canvas: surface.canvas,
    colour: surface.colour,
    trail: (layer, from, to, o) => surface.trail(layer, from, to, lit(o)),
    clear(layer) {
      const c = raw(layer);
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, c.canvas.width, c.canvas.height);
      c.restore();
    },
    shake: (dx = 0, dy = 0) => surface.shake(dx * view.zoom, dy * view.zoom),
    // CSS pixels per street unit.
    scale: () => view.unit,
  };
  for (const name of SHAPES) lens[name] = (layer, o) => surface[name](layer, lit(o));
  // Words stay readable on a small screen.
  lens.text = (layer, o) => surface.text(layer, lit(o.size * view.unit < MIN_TEXT ? { ...o, size: MIN_TEXT / view.unit } : o));

  return {
    surface: lens,
    view: () => view,
    camera: (x) => { cam = x; },
    cam: () => cam,
    scale: () => view.unit,
    visible: (x, margin = 0) => x - cam > -margin && x - cam < view.w + margin,

    // Sizes the board for a box of CSS pixels, with `top` of them kept free above the scene. True when the view changed.
    fit({ w, h, top = 0 }) {
      const unit = Math.min(w / frame.w, (h - top) / frame.h);
      if (!(unit > 0)) return false;
      const density = Math.min(maxDensity, globalThis.devicePixelRatio || 1, MAX_SIDE / Math.max(w, h));
      const size = { w: Math.round(w * density), h: Math.round(h * density) };
      const now = surface.arena();
      const same = now.w === size.w && now.h === size.h && view.unit === unit && view.top === top / unit;
      if (same) return false;
      Object.assign(view, { unit, zoom: unit * density, w: w / unit, h: h / unit, top: top / unit, pad: (w / unit - frame.w) / 2 });
      if (now.w !== size.w || now.h !== size.h) surface.setArena(size);
      return true;
    },

    // Between begin and end every layer is in street units, its origin moved by `origins[layer]`.
    begin(origins) {
      open = Object.keys(origins).map(raw);
      Object.entries(origins).forEach(([, [x, y]], i) => {
        open[i].save();
        open[i].scale(view.zoom, view.zoom);
        open[i].translate(x, y);
      });
    },
    end() {
      for (const c of open) c.restore();
      open = [];
    },

    // World space. A lower depth is drawn first.
    add(depth, draw) { items.push({ depth, draw, n: items.length }); },
    flush() {
      const c = raw(scene);
      lens.clear(scene);
      items.sort((a, b) => a.depth - b.depth || a.n - b.n);
      c.save();
      c.translate(-Math.round(cam * view.zoom) / view.zoom, 0);
      for (const item of items) item.draw(lens, scene);
      c.restore();
      items.length = 0;
    },
  };
}
