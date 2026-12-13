import { defineSnapshot, startGame } from "@engine/engine.js";
import { Game, INTENT, SNAPSHOT, ARENA, TARGET, PHASE, VALUES, READY_TICKS, WORK_TICKS, REVEAL_TICKS, ports, water, planRoute } from "/game.js";

const PALETTE = ["#9fe9ef", "#f5d27b", "#c5b7f0", "#f2b78f", "#9cddbc", "#edbad4", "#a8c5fb", "#f7fbef"];
const TANK = "#092c30", PETROL = "#103b3e", COPPER = "#e8ad79", WATER = "#9fe9ef", CHALK = "#f7fbef", HOT = "#ff7667";
const DISPLAY = 'Impact, Haettenschweiler, "Arial Narrow Bold", "Roboto Condensed", "Liberation Sans Narrow", sans-serif';
const MONO = 'ui-monospace, "SF Mono", "Cascadia Mono", "Roboto Mono", Menlo, Consolas, "Liberation Mono", monospace';
const TAU = Math.PI * 2;
const SIZE = 120, LEFT = 140, TOP = 104;
const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
const fx = { floor: false, rings: [], bubbles: [], shake: 0, pulse: 0, solutionKey: "", solution: null };
const centre = (cell) => ({ x: LEFT + (cell % 3 + 0.5) * SIZE, y: TOP + (Math.floor(cell / 3) + 0.5) * SIZE });
const badge = (i, n) => {
  const cols = Math.min(4, n), width = 576 / cols;
  return { x: 32 + width * (i % cols + 0.5), y: 503 + Math.floor(i / cols) * 55, width };
};
function text(s, x, y, value, size, colour = CHALK, extra = {}) {
  s.text("actors", { x, y, value, size, colour, family: MONO, align: "center", baseline: "middle", ...extra });
}
function burst(x, y, colour, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = i / count * TAU;
    fx.bubbles.push({ x, y, vx: Math.cos(angle) * 90, vy: Math.sin(angle) * 90 - 60, life: 0.8, colour });
  }
}
function floor(s) {
  s.box("world", { x: 0, y: 0, w: 640, h: 600, colour: TANK });
  s.box("world", { x: 18, y: 12, w: 604, h: 576, radius: 24, stroke: 2, colour: "#3c6261" });
  s.box("world", { x: LEFT - 12, y: TOP - 12, w: SIZE * 3 + 24, h: SIZE * 3 + 24, radius: 18, colour: "#061f23" });
  for (const x of [30, 610]) for (const y of [26, 574]) {
    s.disc("world", { x, y, r: 5, colour: "#527776" });
    s.trail("world", { x: x - 3, y }, { x: x + 3, y }, { colour: TANK, width: 2 });
  }
}
function pipe(s, cell, mask, wet, time) {
  const { x, y } = centre(cell);
  s.box("actors", { x: x - 57, y: y - 57, w: 114, h: 114, radius: 13, colour: PETROL });
  s.box("actors", { x: x - 54, y: y - 54, w: 108, h: 108, radius: 10, stroke: 2, colour: "#386568" });
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (const [width, colour] of [[35, "#061f23"], [27, COPPER], [14, wet ? WATER : "#3b302a"]]) {
    for (let d = 0; d < 4; d++) if (mask & (1 << d)) {
      const [dx, dy] = dirs[d];
      s.trail("actors", { x, y }, { x: x + dx * 58, y: y + dy * 58 }, { colour, width });
    }
    s.disc("actors", { x, y, r: width / 2, colour });
  }
  for (let d = 0; d < 4; d++) if (mask & (1 << d)) {
    const [dx, dy] = dirs[d];
    s.box("actors", { x: x + dx * 46 - (dx ? 4 : 20), y: y + dy * 46 - (dy ? 4 : 20), w: dx ? 8 : 40, h: dy ? 8 : 40, radius: 2, colour: COPPER });
    if (wet) {
      const travel = calm ? 27 : (time * 35 + cell * 11) % 45;
      s.disc("actors", { x: x + dx * travel, y: y + dy * travel, r: 3.3, colour: CHALK });
    }
  }
}
function draw(s, snap, ctx) {
  const me = ctx.seat(), n = snap.rot.length, time = ctx.time(), dt = ctx.dt();
  const players = ctx.players(), scores = ctx.scores();
  let view = me >= 0 ? me : snap.active.findIndex(Boolean);
  if (view < 0) view = 0;
  if (me < 0) for (let i = 0; i < n; i++) if (snap.active[i] && scores[i] > scores[view]) view = i;
  if (!fx.floor) { floor(s); fx.floor = true; }

  for (const e of ctx.events("moved")) {
    if (e.player === view) fx.rings.push({ ...centre(e.snapshot.cursor[e.player]), life: 0.22, colour: CHALK });
  }
  for (const e of ctx.events("turned")) {
    if (e.player === view) fx.rings.push({ ...centre(e.snapshot.cursor[e.player]), life: 0.35, colour: COPPER });
  }
  for (const e of ctx.events("linked")) {
    const at = badge(e.player, n);
    burst(at.x, at.y, ctx.colourFor(e.player), e.player === me ? 24 : 10);
    if (e.player === view) burst(554, TOP + (e.snapshot.outlet + 0.5) * SIZE, WATER, 24);
    if (e.player === me) fx.shake = 0.14;
  }
  for (const field of ["beep", "go", "newBoard", "warning", "closed"]) for (const e of ctx.events(field)) {
    fx.pulse = 0.25;
    if (field === "newBoard" || field === "go") fx.rings.push({ x: 320, y: 280, life: 0.35, colour: WATER });
  }
  for (const e of ctx.events("end")) { burst(320, 68, COPPER, 32); fx.pulse = 0.5; }
  fx.pulse = Math.max(0, fx.pulse - dt);
  fx.shake = Math.max(0, fx.shake - dt);
  s.shake(calm ? 0 : Math.sin(time * 70) * fx.shake * 18, 0);
  s.clear("actors");

  const hot = snap.phase === PHASE.WORK && snap.t <= 90;
  const fraction = snap.phase === PHASE.READY ? snap.ready / READY_TICKS : snap.phase === PHASE.WORK ? snap.t / WORK_TICKS : snap.t / REVEAL_TICKS;
  s.box("actors", { x: 48, y: 26, w: 544, h: 17, radius: 8, colour: "#315457" });
  s.box("actors", { x: 48, y: 26, w: Math.max(0, 544 * fraction), h: 17, radius: 8, colour: hot ? HOT : WATER });
  if (hot) for (let x = 52; x < 48 + 544 * fraction; x += 16) s.box("actors", { x, y: 26, w: 4, h: 17, colour: TANK });
  if (fx.pulse) s.box("actors", { x: 45, y: 23, w: 550, h: 23, radius: 10, stroke: 3, colour: CHALK, alpha: fx.pulse * 2 });
  for (let r = 0; r < 3; r++) {
    s.disc("actors", { x: 72 + r * 60, y: 73, r: 19, colour: r === snap.repair ? COPPER : PETROL });
    text(s, 72 + r * 60, 74, VALUES[r], 23, r === snap.repair ? TANK : COPPER);
  }
  text(s, 365, 74, `${snap.repair + 1} / 3`, 28, CHALK);
  text(s, 553, 73, snap.phase === PHASE.WORK ? Math.ceil(snap.t / 30) : snap.phase === PHASE.READY ? "—" : "✓", 39, hot ? HOT : WATER);

  let packed = snap.rot[view], wet = snap.wet[view];
  const reveal = (snap.phase === PHASE.REVEAL || snap.over) && !snap.done[view];
  if (reveal) {
    const key = `${snap.types}:${snap.inlet}:${snap.outlet}:${packed}`;
    if (key !== fx.solutionKey) { fx.solutionKey = key; fx.solution = planRoute(snap.types, snap.inlet, snap.outlet, packed); }
    if (fx.solution) { packed = fx.solution.rot; wet = water(snap.types, packed, snap.inlet, snap.outlet).wet; }
  }
  for (let cell = 0; cell < 9; cell++) pipe(s, cell, ports(snap.types, packed, cell), !!(wet & (1 << cell)), time);

  const iy = TOP + (snap.inlet + 0.5) * SIZE, oy = TOP + (snap.outlet + 0.5) * SIZE;
  s.trail("actors", { x: 73, y: iy }, { x: LEFT - 3, y: iy }, { colour: COPPER, width: 28 });
  s.trail("actors", { x: 73, y: iy }, { x: LEFT - 3, y: iy }, { colour: WATER, width: 13 });
  s.poly("actors", { points: [{ x: 52, y: iy - 24 }, { x: 88, y: iy }, { x: 52, y: iy + 24 }], colour: WATER });
  s.trail("actors", { x: LEFT + SIZE * 3 + 3, y: oy }, { x: 554, y: oy }, { colour: COPPER, width: 28 });
  s.disc("actors", { x: 556, y: oy, r: 28, colour: TANK });
  s.disc("actors", { x: 556, y: oy, r: 27, colour: snap.done[view] || reveal ? WATER : COPPER, stroke: 6 });
  if (snap.done[view] || reveal) text(s, 556, oy, "✓", 35, WATER);
  else s.disc("actors", { x: 556, y: oy, r: 8, colour: COPPER });

  const cursor = centre(snap.cursor[view]);
  // Local selection is always a shape; spectators get a thinner observer frame.
  s.box("actors", { x: cursor.x - 55, y: cursor.y - 55, w: 110, h: 110, radius: 11, stroke: me >= 0 ? 5 : 2, colour: CHALK });
  if (me >= 0) {
    s.box("actors", { x: cursor.x - 49, y: cursor.y - 49, w: 98, h: 98, radius: 7, stroke: 2, colour: CHALK });
    s.poly("actors", { points: [{ x: cursor.x - 12, y: cursor.y - 56 }, { x: cursor.x + 12, y: cursor.y - 56 }, { x: cursor.x, y: cursor.y - 42 }], colour: CHALK });
  }
  if (snap.flash[view] > 0) s.arc("actors", { x: cursor.x, y: cursor.y, r: 34 + (6 - snap.flash[view]) * 2, from: -1.4, to: 1.2, colour: CHALK, width: 4, alpha: snap.flash[view] / 6 });

  for (let i = 0; i < n; i++) {
    const { x, y, width } = badge(i, n), colour = ctx.colourFor(i);
    s.box("actors", { x: x - width / 2 + 5, y: y - 20, w: width - 10, h: 47, radius: 7, colour: PETROL });
    const bx = x - width / 2 + 23;
    s.disc("actors", { x: bx, y: y - 1, r: 13, colour, alpha: snap.active[i] ? 1 : 0.4 });
    text(s, bx, y - 1, i + 1, 16, TANK, { weight: 800 });
    if (i === me) s.poly("actors", { points: [{ x: bx, y: y - 19 }, { x: bx + 18, y: y - 1 }, { x: bx, y: y + 17 }, { x: bx - 18, y: y - 1 }], colour: CHALK, stroke: 2 });
    const name = players[i]?.name ?? `#${i + 1}`;
    const label = i === me ? "YOU" : name.length > 7 ? `${name.slice(0, 6)}…` : name;
    text(s, x + 14, y - 8, label, 24, CHALK, { maxWidth: width - 57, family: DISPLAY });
    const status = !snap.active[i] ? "×" : snap.done[i] ? `+${snap.award[i]} ✓` : `${snap.solved[i]}/3`;
    text(s, x + 14, y + 13, status, 20, snap.done[i] ? WATER : COPPER);
  }
  fx.rings = fx.rings.filter((r) => (r.life -= dt) > 0);
  for (const r of fx.rings) s.disc("actors", { x: r.x, y: r.y, r: 30 + (0.35 - r.life) * 100, colour: r.colour, stroke: 3, alpha: Math.min(1, r.life * 2) });
  fx.bubbles = fx.bubbles.filter((b) => (b.life -= dt) > 0);
  for (const b of fx.bubbles) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    s.disc("actors", { x: b.x, y: b.y, r: 4, stroke: 2, colour: b.colour, alpha: Math.min(1, b.life * 2) });
  }
  if (snap.ready > 0) {
    s.disc("actors", { x: 320, y: 284, r: 86, colour: TANK, alpha: 0.96 });
    text(s, 320, 288, Math.ceil(snap.ready / 15), 116, CHALK, { family: DISPLAY });
  }

  if (me < 0) ctx.hud(`Watching ${players[view]?.name ?? "the workshop"}. Your seat opens next match.`);
  else if (snap.over) ctx.hud(ctx.isHost() ? "Repair shift complete. Enter or the button opens the next shift." : "Repair shift complete. Waiting for the host to reopen the bench.");
  else if (!snap.active[me]) ctx.hud("Your bench is closed. Join the next match to repair again.");
  else if (snap.phase === PHASE.READY) ctx.hud("Find the triangle inlet. Join it to the round outlet: select, then rotate.");
  else if (snap.phase === PHASE.REVEAL) ctx.hud(snap.done[me] ? `Sealed! +${snap.award[me]} points. Next repair in a moment.` : "Time. A working route is shown; follow the water and try the next repair.");
  else if (snap.done[me]) ctx.hud(`Connected! +${snap.award[me]} points. Watch the other benches until the clock ends.`);
  else ctx.hud(`Repair ${snap.repair + 1}: connect triangle → circle for ${VALUES[snap.repair]} points${snap.first ? "." : " +2 if first."} Move the square; tap Rotate.`);
}

startGame({
  title: "Copperline", Simulation: Game, schema: defineSnapshot(SNAPSHOT), intent: INTENT,
  arena: () => ARENA, target: () => TARGET, minPlayers: 2, palette: PALETTE, nextKey: "Enter",
  bindings: {
    mx: { keys: { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 }, axis: 0 },
    my: { keys: { ArrowUp: -1, ArrowDown: 1, KeyW: -1, KeyS: 1 }, axis: 1 },
    turn: { keys: { Space: 1, KeyX: 1 }, buttons: { 0: 1 } },
  },
  audioMap: {
    moved: { sound: "click", only: "me", gain: 0.35 },
    turned: { sound: "thud", gain: 0.12 },
    wrench: { field: "turned", sound: "click", only: "me", gain: 0.75 },
    linked: { sound: "pickup", gain: 0.35 },
    myLink: { field: "linked", sound: "score", only: "me", pitch: (snap) => 1 + snap.repair * 0.12 },
    beep: "beep", go: "go", newBoard: { sound: "pop", pitch: (snap) => 0.9 + snap.repair * 0.15 },
    warning: { sound: "tick", gain: 0.5, pitch: (snap) => 1 + (90 - snap.t) / 90 },
    closed: { sound: "thud", gain: 0.6 }, end: "win",
  },
  labels: {
    round: () => null,
    over(winner, info) {
      if (winner) return `${winner} is chief engineer!`;
      const snap = info.snapshot;
      const best = Math.max(0, ...(snap?.earned.filter((_, i) => snap.active[i]) ?? []));
      const leaders = info.players.filter((_, i) => snap?.active[i] && snap.earned[i] === best);
      if (!best) return "No repairs sealed. Fresh pipes, fresh start?";
      return leaders.length === 1 ? `${leaders[0].name} leads this shift: +${best} points.` : `Shared shift honours: +${best} points. Race again for a clear lead.`;
    },
    next: (matchOver) => matchOver ? "Open a new workshop" : "Next repair shift",
  },
  scoreboard(players, scores, snap) {
    return players.map((p, i) => ({ ...p, score: scores[i], alive: snap ? snap.active[i] : true,
      state: !snap?.active[i] && snap ? "away" : snap?.done[i] ? "sealed" : "working",
      note: !snap ? "ready" : !snap.active[i] ? "bench closed" : snap.over ? `+${snap.earned[i]} this shift` : snap.done[i] ? `sealed · +${snap.award[i]}` : `${snap.solved[i]}/3 repairs`,
    }));
  },
  onRound() { fx.floor = false; fx.rings = []; fx.bubbles = []; fx.shake = 0; fx.pulse = 0; fx.solutionKey = ""; fx.solution = null; },
  draw,
});
