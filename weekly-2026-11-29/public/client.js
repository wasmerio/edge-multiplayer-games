import { defineSnapshot, startGame } from "@engine/engine.js";
import { Game, INTENT, SNAPSHOT, ARENA, TARGET, READY_TICKS, AIM_TICKS, FLIGHT_TICKS, RESULT_TICKS, ENDS, MAX_CHARGE, PHASE, tee, distanceFor, multiplier } from "/game.js";

const PALETTE = ["#edda87", "#9fdaeb", "#d5b4ef", "#f0bd8c", "#9ce0bd", "#f0b7ce", "#b7c6fa", "#f7f3df"];
const TURF = "#123329", STRIPE = "#193c30", INK = "#f5f0d9", SAGE = "#b9cbb8", LIME = "#d9e88b", HOT = "#ff886f";
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Times New Roman", serif';
const MONO = 'ui-monospace, "SF Mono", "Cascadia Mono", "Roboto Mono", Menlo, Consolas, "Liberation Mono", monospace';
const TAU = Math.PI * 2;
const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
const fx = { floor: false, particles: [], rings: [], floats: [] };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function text(s, x, y, value, size = 22, colour = INK, extra = {}) {
  s.text("actors", { x, y, value, size, colour, family: MONO, align: "center", baseline: "middle", ...extra });
}
function ring(s, x, y, r, colour = INK, width = 2, alpha = 1) {
  s.disc("actors", { x, y, r, colour, stroke: width, alpha });
}
function rack(i, n) {
  const cols = Math.min(n, 4), width = 608 / cols;
  return { x: 16 + (i % cols) * width, y: 516 + Math.floor(i / cols) * 59, w: width - 6 };
}
function endpoint(snap, i) {
  return snap.shots[i] === 2 ? { x: snap.x2[i], y: snap.y2[i] } : { x: snap.x1[i], y: snap.y1[i] };
}
function burst(x, y, colour, count) {
  if (calm) return;
  for (let j = 0; j < count; j++) {
    const a = j * TAU / count, speed = 50 + (j % 3) * 35;
    fx.particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0.55, colour });
  }
}
function events(snap, ctx) {
  const me = ctx.seat();
  for (const e of ctx.events("thrown")) {
    const start = tee();
    fx.rings.push({ ...start, life: 0.45, colour: ctx.colourFor(e.player), big: e.player === me });
  }
  for (const e of ctx.events("landed")) {
    const p = endpoint(e.snapshot, e.player);
    burst(p.x, p.y, ctx.colourFor(e.player), e.player === me ? 18 : 8);
    fx.rings.push({ ...p, life: 0.45, colour: ctx.colourFor(e.player), big: e.player === me });
  }
  for (const e of ctx.events("scored")) {
    const r = rack(e.player, snap.active.length);
    fx.floats.push({ x: r.x + r.w / 2, y: r.y - 9, life: 1.2, value: `+${e.snapshot.award[e.player]}`, colour: ctx.colourFor(e.player), big: e.player === me });
    if (e.player === me) burst(snap.tx, snap.ty, LIME, 22);
  }
  for (const e of ctx.events("missed")) {
    const r = rack(e.player, snap.active.length);
    fx.floats.push({ x: r.x + r.w / 2, y: r.y - 9, life: 0.9, value: "—", colour: SAGE });
  }
  for (const e of ctx.events("charged")) if (e.player === me) fx.rings.push({ ...tee(), life: 0.45, colour: INK, big: true });
  for (const e of ctx.events("opened")) fx.rings.push({ x: e.snapshot.tx, y: e.snapshot.ty, life: 0.6, colour: INK, big: true });
  for (const e of ctx.events("finished")) burst(320, 280, LIME, 40);
}
function floor(s) {
  if (fx.floor) return;
  fx.floor = true;
  s.box("world", { x: 0, y: 0, w: 640, h: 640, colour: TURF });
  for (let y = 0; y < 510; y += 64) s.box("world", { x: 0, y, w: 640, h: 32, colour: STRIPE });
  s.box("world", { x: 10, y: 86, w: 620, h: 365, colour: SAGE, stroke: 2, radius: 120, alpha: 0.16 });
  for (let x = 24; x < 640; x += 40) s.disc("world", { x, y: 494, r: 1.5, colour: SAGE, alpha: 0.3 });
  s.box("world", { x: 0, y: 506, w: 640, h: 134, colour: "#0c271f" });
  s.trail("world", { x: 0, y: 505 }, { x: 640, y: 505 }, { colour: SAGE, width: 2 });
}
function target(s, snap, ctx) {
  const { tx: x, ty: y } = snap;
  for (const r of [86, 52, 24]) ring(s, x, y, r, INK, r === 86 ? 3 : 2, r === 86 ? 0.8 : 0.4);
  for (const [r, value] of [[72, "1"], [40, "3"]]) text(s, x + r, y, value, 18, INK, { alpha: 0.7 });
  s.disc("actors", { x, y, r: 9, colour: INK });
  s.disc("actors", { x: x - 3, y: y - 3, r: 3, colour: "#ffffff" });
  const breathe = calm ? 0 : Math.sin(ctx.time() * 2) * 1.8;
  ring(s, x, y, 14 + breathe, LIME, 2, 0.9);
  // The wind pennant's length is its actual sideways displacement.
  const wy = 64, wx = 320, end = wx + snap.wind * 1.25;
  s.trail("actors", { x: wx, y: wy }, { x: end, y: wy }, { colour: SAGE, width: 3 });
  if (snap.wind !== 0) {
    const d = Math.sign(snap.wind);
    s.poly("actors", { points: [{ x: end, y: wy }, { x: end - d * 11, y: wy - 7 }, { x: end - d * 11, y: wy + 7 }], colour: SAGE });
  } else ring(s, wx, wy, 5, SAGE);
  text(s, 180, wy, "WIND", 19, SAGE);
  text(s, 451, wy, Math.abs(snap.wind), 21, INK);
}
function clocks(s, snap, ctx) {
  for (let i = 0; i < ENDS; i++) {
    const x = 27 + i * 35;
    s.disc("actors", { x, y: 25, r: 13, colour: i === snap.end ? LIME : "#284c3d" });
    text(s, x, 25, i + 1, 17, i === snap.end ? TURF : INK);
  }
  const length = snap.phase === PHASE.READY ? READY_TICKS : snap.phase === PHASE.AIM ? AIM_TICKS : snap.phase === PHASE.SETTLE ? FLIGHT_TICKS : RESULT_TICKS;
  const ticks = snap.phase === PHASE.READY ? snap.ready : snap.over ? 0 : snap.t;
  const part = clamp((ticks - ctx.tickFraction()) / length, 0, 1);
  const danger = snap.phase === PHASE.AIM && snap.t <= 60;
  s.box("actors", { x: 191, y: 17, w: 375, h: 16, colour: "#284c3d", radius: 8 });
  s.box("actors", { x: 191, y: 17, w: 375 * part, h: 16, colour: danger ? HOT : LIME, radius: 8 });
  if (danger) for (let x = 202; x < 560; x += 22) s.trail("actors", { x, y: 17 }, { x: x - 8, y: 33 }, { colour: TURF, width: 2 });
  text(s, 603, 25, `×${multiplier(snap.end)}`, 23, LIME);
}
function launcher(s, snap, ctx) {
  const me = ctx.seat(), start = tee();
  s.ellipse("actors", { ...start, rx: 37, ry: 12, colour: "#0c271f" });
  ring(s, start.x, start.y, 21, SAGE, 2, 0.5);
  if (me < 0 || !snap.active[me]) return;
  const a = snap.angle[me] * Math.PI / 180;
  const dx = Math.sin(a), dy = -Math.cos(a);
  const canThrow = snap.phase === PHASE.AIM && snap.shots[me] < 2 && snap.age[me] === FLIGHT_TICKS;
  if (canThrow || snap.phase === PHASE.READY) {
    for (let d = 36; d <= 150; d += 18) s.disc("actors", { x: start.x + dx * d, y: start.y + dy * d, r: 2.7, colour: INK, alpha: 0.75 });
    s.poly("actors", { points: [{ x: start.x + dx * 76, y: start.y + dy * 76 }, { x: start.x + dx * 60 - dy * 8, y: start.y + dy * 60 + dx * 8 }, { x: start.x + dx * 60 + dy * 8, y: start.y + dy * 60 - dx * 8 }], colour: INK });
    s.disc("actors", { ...start, r: 14, colour: ctx.colourFor(me) });
    ring(s, start.x, start.y, 19, INK, 2);
  }
  // The chalk notch is a rough range guide; crosswind still needs compensation.
  const distance = Math.hypot(snap.tx - start.x, snap.ty - start.y);
  const guide = clamp((distance - distanceFor(0)) / (distanceFor(MAX_CHARGE) - distanceFor(0)), 0, 1);
  s.box("actors", { x: 180, y: 464, w: 280, h: 18, colour: "#284c3d", radius: 9 });
  s.box("actors", { x: 180, y: 464, w: 280 * snap.charge[me] / MAX_CHARGE, h: 18, colour: ctx.colourFor(me), radius: 9 });
  s.trail("actors", { x: 180 + guide * 280, y: 459 }, { x: 180 + guide * 280, y: 487 }, { colour: INK, width: 3 });
  text(s, 125, 473, "POWER", 18, SAGE);
  text(s, 513, 473, `${snap.charge[me]}`, 22, INK);
}
function bowls(s, snap, ctx) {
  const n = snap.active.length, me = ctx.seat(), start = tee();
  const order = Array.from({ length: n }, (_, i) => i).filter((i) => i !== me);
  if (me >= 0 && me < n) order.push(me);
  for (const i of order) {
    if (!snap.active[i]) continue;
    for (let j = 1; j <= snap.shots[i]; j++) {
      const ex = snap[`x${j}`][i], ey = snap[`y${j}`][i];
      const flying = j === snap.shots[i] && snap.age[i] < FLIGHT_TICKS;
      const part = flying ? clamp((snap.age[i] + ctx.tickFraction()) / FLIGHT_TICKS, 0, 1) : 1;
      const rawX = start.x + (ex - start.x) * part, ground = start.y + (ey - start.y) * part;
      const lift = flying ? Math.sin(part * Math.PI) * 55 : 0;
      const x = clamp(rawX, 22, 618), y = clamp(ground - lift, 22, 444);
      const outside = rawX !== x || ground - lift !== y;
      s.ellipse("actors", { x: x + 3, y: clamp(ground + 8, 30, 452), rx: 13, ry: 5, colour: "#061b15", alpha: 0.6 });
      if (outside && !flying) {
        const a = Math.atan2(ey - y, ex - x), dx = Math.cos(a), dy = Math.sin(a);
        s.poly("actors", { points: [{ x: x + dx * 14 - dy * 7, y: y + dy * 14 + dx * 7 }, { x: x + dx * 21, y: y + dy * 21 }, { x: x + dx * 14 + dy * 7, y: y + dy * 14 - dx * 7 }], colour: INK, stroke: 2, closed: false });
      }
      if (!flying && snap.closest[i]) ring(s, x, y, 22, LIME, 3);
      s.disc("actors", { x, y, r: 14, colour: "#061b15" });
      s.disc("actors", { x, y, r: 12, colour: ctx.colourFor(i) });
      s.arc("actors", { x, y, r: 9, from: -2.7, to: -1.1, colour: INK, width: 2, alpha: 0.65 });
      text(s, x, y + 1, i + 1, 17, TURF, { weight: 800 });
      if (i === me) { ring(s, x, y, 17, INK, 2); ring(s, x, y, 20, INK, 1); }
    }
  }
}
function racks(s, snap, ctx) {
  const me = ctx.seat();
  for (let i = 0; i < snap.active.length; i++) {
    const r = rack(i, snap.active.length), colour = ctx.colourFor(i);
    s.box("actors", { ...r, h: 52, radius: 8, colour: i === me ? "#32523b" : "#193c30" });
    if (i === me) {
      s.box("actors", { ...r, h: 52, radius: 8, colour: INK, stroke: 2 });
      s.poly("actors", { points: [{ x: r.x + 2, y: r.y + 15 }, { x: r.x + 10, y: r.y + 21 }, { x: r.x + 2, y: r.y + 27 }], colour: INK });
    }
    text(s, r.x + 22, r.y + 18, i + 1, 21, colour, { weight: 800 });
    text(s, r.x + 42, r.y + 18, (ctx.players()[i]?.name ?? `Seat ${i + 1}`).slice(0, 9), 20, INK, { align: "left", maxWidth: r.w - 48 });
    if (!snap.active[i]) text(s, r.x + r.w / 2, r.y + 39, "LEFT", 17, SAGE);
    else if (snap.phase >= PHASE.RESULT) text(s, r.x + r.w / 2, r.y + 39, `${snap.closest[i] ? "◆ " : ""}+${snap.award[i]}`, 19, snap.closest[i] ? LIME : INK);
    else {
      for (let j = 0; j < 2; j++) {
        const x = r.x + 50 + j * 24, y = r.y + 39;
        if (snap.shots[i] > j) ring(s, x, y, 5, colour, 2, 0.5);
        else s.disc("actors", { x, y, r: 5, colour });
      }
      if (snap.holding[i]) s.box("actors", { x: r.x + 93, y: r.y + 35, w: Math.max(2, (r.w - 102) * snap.charge[i] / MAX_CHARGE), h: 7, colour });
    }
  }
}
function cosmetics(s, ctx) {
  const dt = ctx.dt();
  fx.rings = fx.rings.filter((p) => (p.life -= dt) > 0);
  for (const p of fx.rings) if (!calm) ring(s, p.x, p.y, 16 + (0.6 - p.life) * (p.big ? 100 : 60), p.colour, p.big ? 3 : 2, Math.min(1, p.life * 2));
  fx.particles = fx.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of fx.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    s.disc("actors", { x: p.x, y: p.y, r: 2.5, colour: p.colour, alpha: Math.min(1, p.life * 2) });
  }
  fx.floats = fx.floats.filter((p) => (p.life -= dt) > 0);
  for (const p of fx.floats) {
    if (!calm) p.y -= 12 * dt;
    text(s, p.x, p.y, p.value, p.big ? 32 : 25, p.colour, { weight: 800, alpha: Math.min(1, p.life * 3), outline: { colour: TURF, width: 5 } });
  }
}
function hud(snap, ctx) {
  const me = ctx.seat(), end = `End ${snap.end + 1}/${ENDS}${multiplier(snap.end) === 2 ? " · double points" : ""}.`;
  if (me < 0) ctx.hud("Watching the lawn. You get a bowl in the next match.");
  else if (snap.over) ctx.hud(ctx.isHost() ? "Round measured. Enter or the button opens the next round." : "Round measured. Waiting for the host to open the next round.");
  else if (!snap.active[me]) ctx.hud("Your seat has left play. Rejoin for a seat next match.");
  else if (snap.phase === PHASE.READY) ctx.hud("Aim left/right. Hold Space for power; release to bowl. Two tries per end.");
  else if (snap.phase === PHASE.RESULT) ctx.hud(`${end} +${snap.award[me]}${snap.closest[me] ? " — closest to the jack!" : ". Your better bowl counts."}`);
  else if (snap.phase === PHASE.SETTLE) ctx.hud("Bowls down. Let the last flight land, then measure.");
  else if (snap.age[me] < FLIGHT_TICKS) ctx.hud(`${end} In flight. Watch the landing${snap.shots[me] === 1 ? "; adjust your second bowl." : "."}`);
  else if (snap.shots[me] >= 2) ctx.hud(`${end} Both bowls down. Can anyone get closer?`);
  else if (snap.holding[me]) ctx.hud(`${end} Release to throw. Chalk notch = rough range; allow for wind.`);
  else ctx.hud(`${end} ${snap.shots[me] ? "One bowl left: correct your aim and power." : "Aim, hold for power, release. Watch the wind arrow."}`);
}
function draw(surface, snap, ctx) {
  floor(surface);
  events(snap, ctx);
  surface.clear("actors");
  target(surface, snap, ctx);
  clocks(surface, snap, ctx);
  launcher(surface, snap, ctx);
  bowls(surface, snap, ctx);
  racks(surface, snap, ctx);
  cosmetics(surface, ctx);
  if (snap.ready > 0) {
    surface.disc("actors", { x: 320, y: 285, r: 67, colour: TURF, alpha: 0.92 });
    text(surface, 320, 285, Math.ceil(snap.ready / 30), 102, INK, { family: SERIF });
  }
  hud(snap, ctx);
}

startGame({
  title: "Jack & Drift", Simulation: Game, schema: defineSnapshot(SNAPSHOT), intent: INTENT,
  arena: () => ARENA, target: () => TARGET, minPlayers: 2, palette: PALETTE, nextKey: "Enter",
  bindings: {
    aim: { keys: { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 }, axis: 0 },
    bowl: { keys: { Space: 1, KeyJ: 1 }, buttons: { 0: 1 } },
  },
  audioMap: {
    turned: { sound: "click", only: "me", gain: 0.35 },
    charged: { sound: "powerup", only: "me", gain: 0.4 },
    thrown: { sound: "whoosh", gain: 0.35 },
    landed: { sound: "thud", gain: 0.3 },
    landingMe: { field: "landed", sound: "bounce", only: "me", gain: 0.55 },
    scored: { sound: "blip", gain: 0.2, pitch: (snap) => 0.85 + snap.end * 0.12 },
    scoreMe: { field: "scored", sound: "score", only: "me", pitch: (snap, i) => 0.9 + snap.award[i] * 0.035 },
    missed: { sound: "buzz", only: "me", gain: 0.3 },
    beep: { sound: "beep", gain: 0.5 }, go: "go",
    opened: { sound: "pop", pitch: (snap) => 1 + snap.end * 0.15 },
    warning: { sound: "tick", gain: 0.4, pitch: (snap) => 1 + (60 - snap.t) / 60 },
    measured: { sound: "click", gain: 0.4 }, finished: "fanfare",
  },
  labels: {
    round: () => null,
    over(winner, info) {
      if (winner) return `${winner} takes the club cup!`;
      const totals = info.snapshot?.total ?? [];
      const best = Math.max(0, ...totals.filter((_, i) => info.snapshot.active[i]));
      const leaders = totals.flatMap((v, i) => v === best && info.snapshot.active[i] ? [info.players[i]?.name ?? "A bowler"] : []);
      return best ? `${leaders.length === 1 ? leaders[0] : "Shared honours"} · ${best} this round. First to ${info.target}.` : "A quiet lawn. No points this round.";
    },
    next: (won) => won ? "Another club cup" : "Next four ends",
  },
  scoreboard(players, scores, snap) {
    return players.map((p, i) => ({
      ...p, score: scores[i], alive: snap ? snap.active[i] : true,
      state: !snap ? "" : !snap.active[i] ? "left" : snap.closest[i] ? "closest" : snap.holding[i] ? "charging" : "bowling",
      note: !snap ? "two bowls" : !snap.active[i] ? "left the lawn" : snap.phase >= PHASE.RESULT ? `+${snap.award[i]}${snap.closest[i] ? " · nearest" : " · measured"}` : snap.holding[i] ? "charging" : `${2 - snap.shots[i]} bowls left`,
    }));
  },
  onRound() { fx.floor = false; fx.particles = []; fx.rings = []; fx.floats = []; },
  draw,
});
