// Ice the Biscuit: pipe icing along a biscuit's dotted line. The pointer's place is judged dot by dot, in order.
const TAU = 6.283185307179586;
const spikes = (points, outer, inner) => Array.from({ length: points * 2 }, (_, i) => {
  const angle = (i / (points * 2)) * TAU - TAU / 4;
  const r = i % 2 ? inner : outer;
  return [128 + Math.cos(angle) * r, 128 + Math.sin(angle) * r];
});
// Outlines in biscuit units, 0 to 255 each way.
const SHAPES = {
  round: spikes(8, 90, 90),
  diamond: [[128, 30], [206, 128], [128, 226], [50, 128]],
  star: spikes(5, 100, 45),
  tree: [[128, 28], [168, 92], [148, 92], [196, 160], [142, 160], [142, 218], [114, 218], [114, 160], [60, 160], [108, 92], [88, 92]],
  snowflake: spikes(6, 100, 56),
};
// By level; level 0 is the trial: one straight, thick line.
const POOL = [[], ["round", "diamond"], ["star", "tree"], ["snowflake", "star", "tree"]];
const WIDTH = [30, 24, 19, 16];
const GAP = [22, 20, 18, 16];
const SPEED = [2, 3, 3, 3];
// A longer leap between two samples is a lift, not a stroke.
const JUMP = 64;

const far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function reach(p, a, b) {
  const span = far(a, b) ** 2;
  const t = span ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / span)) : 0;
  return far(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
}
const astray = (spec, p) => spec.corners.slice(1).reduce((least, corner, i) => Math.min(least, reach(p, spec.corners[i], corner)), 999);

// The point that lies `way` units along the line.
function along(corners, way) {
  for (let i = 1; i < corners.length; i++) {
    const span = far(corners[i - 1], corners[i]);
    if (way <= span || i === corners.length - 1) {
      const t = span ? Math.min(1, way / span) : 0;
      return [corners[i - 1][0] + (corners[i][0] - corners[i - 1][0]) * t, corners[i - 1][1] + (corners[i][1] - corners[i - 1][1]) * t];
    }
    way -= span;
  }
  return corners[0];
}

export default {
  id: "ice-the-biscuit",
  category: "fingers",
  verb: "Ice along the dots",
  cast: 1,
  sensors: ["tap"],
  length: "short",
  timeout: "score",
  signals: ["x", "y", "pipe"],
  player: ["iced", "x", "y", "pen", "off"],
  shared: [],

  setup(rng, { level }) {
    let corners = [[34, rng.int(76, 180)], [222, rng.int(76, 180)]];
    let shape = "line";
    if (level > 0) {
      shape = rng.pick(POOL[level]);
      const outline = SHAPES[shape];
      const from = rng.int(0, outline.length - 1);
      const turn = rng.int(0, 1) ? 1 : outline.length - 1;
      const size = rng.int(88, 100) / 100;
      corners = outline.map((_, i) => outline[(from + i * turn) % outline.length].map((v) => Math.round(128 + (v - 128) * size)));
      corners.push(corners[0]);
    }
    const length = corners.slice(1).reduce((sum, corner, i) => sum + far(corners[i], corner), 0);
    const count = Math.round(length / GAP[level]);
    const dots = Array.from({ length: count + 1 }, (_, i) => along(corners, (i * length) / count).map(Math.round));
    return { level, shape, corners, dots, length: Math.round(length), width: WIDTH[level], speed: SPEED[level] };
  },

  start(spec, cast) {
    return { members: Array.from({ length: cast }, () => ({ iced: 0, off: 0, pen: null })), good: [], bad: [] };
  },

  step(state, spec, input) {
    state.good = [];
    state.bad = [];
    state.members.forEach((member, j) => {
      const sent = input[j] ?? {};
      if (!(sent.pipe > 0)) { member.pen = null; return; }
      const now = [sent.x || 0, sent.y || 0];
      const from = member.pen ?? now;
      member.pen = now;
      const stroke = far(from, now);
      if (stroke > JUMP || member.iced >= spec.dots.length) return;
      let passed = 0;
      while (passed < 4 && member.iced < spec.dots.length && reach(spec.dots[member.iced], from, now) <= spec.width) { member.iced += 1; passed += 1; }
      if (passed && (member.iced % 6 === 0 || member.iced === spec.dots.length)) state.good.push(j);
      // Icing beside the line counts against the biscuit once the first dot is iced.
      if (passed || member.iced === 0 || astray(spec, now) <= spec.width) return;
      if (Math.floor((member.off + stroke) / 40) > Math.floor(member.off / 40)) state.bad.push(j);
      member.off += stroke;
    });
  },

  publish(state, out) {
    state.members.forEach((member, j) => {
      out.player[j].iced = Math.min(255, member.iced);
      out.player[j].x = member.pen ? member.pen[0] : 0;
      out.player[j].y = member.pen ? member.pen[1] : 0;
      out.player[j].pen = member.pen ? 1 : 0;
      out.player[j].off = Math.min(255, Math.round(member.off / 4));
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((member) => Math.max(0, Math.min(1, member.iced / spec.dots.length - member.off / spec.length)));
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state, spec) => state.members.every((member) => member.iced >= spec.dots.length),

  perfect(spec, tick) {
    const [x, y] = along(spec.corners, Math.min(spec.length, tick * spec.speed));
    return { x: Math.round(x), y: Math.round(y), pipe: 1 };
  },
};
