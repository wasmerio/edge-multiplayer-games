// Small motion helpers for cosmetic animation. Time comes from ctx.time() and ctx.dt().
export const TAU = Math.PI * 2;
export const clamp01 = (t) => Math.max(0, Math.min(1, t));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - (1 - clamp01(t)) ** 3;
export const easeInOut = (t) => { const u = clamp01(t); return u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2; };
export const pulse = (time, hz = 1) => 0.5 + 0.5 * Math.sin(time * TAU * hz);
// Moves a value toward a target at a rate that does not depend on the frame rate.
export const approach = (value, target, rate, dt) => value + (target - value) * (1 - Math.exp(-rate * dt));

// The host's positions change once per tick and are drawn every frame: each frame shows a point between the last two ticks.
// A step longer than `jump` is a move to another place, shown at once.
export function createGlide(jump = 40) {
  let tick = null;
  let from = { x: [], y: [] };
  let to = { x: [], y: [] };
  return {
    reset() { tick = null; },
    // `part` is how far the screen is past `now`, 0 to 1.
    at(now, x, y, part) {
      if (now !== tick) {
        from = tick === null ? { x: [...x], y: [...y] } : to;
        to = { x: [...x], y: [...y] };
        tick = now;
      }
      const t = clamp01(part);
      const between = (a, b) => (a === undefined || Math.abs(b - a) > jump ? b : lerp(a, b, t));
      return { x: to.x.map((b, i) => between(from.x[i], b)), y: to.y.map((b, i) => between(from.y[i], b)) };
    },
  };
}

export function createParticles() {
  let list = [];
  return {
    clear() { list = []; },
    burst(x, y, { count = 12, speed = 160, life = 0.6, colours = ["#fff"], gravity = 260, size = 3 } = {}) {
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * TAU + (i % 3) * 0.4;
        const v = speed * (0.6 + ((i * 37) % 10) / 20);
        list.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * 0.4, life, max: life, colour: colours[i % colours.length], gravity, size });
      }
    },
    draw(stage, dt) {
      list = list.filter((p) => (p.life -= dt) > 0);
      for (const p of list) {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        stage.add(900, (surface, layer) => surface.disc(layer, { x: p.x, y: p.y, r: p.size, colour: p.colour, alpha: clamp01((p.life / p.max) * 1.5) }));
      }
    },
  };
}
