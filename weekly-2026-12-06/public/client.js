import { defineSnapshot, startGame } from "@engine/engine.js";
import { Game, INTENT, SNAPSHOT, ARENA, TARGET, READY_TICKS, ROOT_TICKS, BLOOM_CD, LEAD_CD, HARVEST_TICKS, HARVESTS, cross, unpack } from "/game.js";

const PALETTE = ["#efcf70", "#8bcee7", "#eba4cf", "#8ee2bc", "#efb586", "#bcb4ef", "#f1f4da", "#bbd982"];
const SOIL = "#102e26", GRID = "#37594b", CREAM = "#f3f5da", SNIP = "#ff897b";
const FONT = 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", "Trebuchet MS", "Segoe UI", sans-serif';
const TAU = Math.PI * 2;
const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
const fx = { bits: [], rings: [], shake: 0, chime: 0 };
const point = (cell, arena) => ({ x: (cell % 7 + 0.5) * arena.w / 7, y: arena.h / 8 + (Math.floor(cell / 7) + 0.5) * arena.h / 8 });

function burst(at, colour, big) {
  if (calm) return;
  for (let i = 0; i < (big ? 18 : 8); i++) {
    const a = i * 2.39996;
    fx.bits.push({ ...at, vx: Math.cos(a) * (big ? 110 : 55), vy: Math.sin(a) * 80 - 35, life: 0.65, colour });
  }
}
function draw(surface, snap, ctx) {
  const arena = surface.arena(), { w, h } = arena;
  const me = ctx.seat(), now = ctx.time(), dt = ctx.dt();
  const cw = w / 7, ch = h / 8, board = unpack(snap.tiles);
  const players = ctx.players();
  for (const field of ["moved", "planted", "bloomed", "snipped", "denied", "scored"]) {
    for (const e of ctx.events(field)) {
      const at = point(e.snapshot.cell[e.player], arena);
      const colour = field === "snipped" || field === "denied" ? SNIP : ctx.colourFor(e.player);
      if (field !== "moved" || e.player === me) fx.rings.push({ ...at, life: 0.5, colour, cross: field === "snipped" || field === "denied", big: e.player === me });
      if (field === "bloomed" || field === "scored") burst(at, colour, e.player === me);
      if (field === "snipped" && e.player === me) fx.shake = 0.18;
      if (field === "scored") fx.rings.push({ ...at, life: 0.9, colour: CREAM, value: `+${e.snapshot.land[e.player] * (e.snapshot.harvest === HARVESTS ? 2 : 1)}` });
    }
  }
  for (const field of ["beep", "go", "bell", "finished"]) for (const e of ctx.events(field)) {
    fx.chime = field === "finished" ? 1 : 0.4;
    if (field === "finished") burst({ x: w / 2, y: ch / 2 }, CREAM, true);
  }
  fx.shake = Math.max(0, fx.shake - dt);
  fx.chime = Math.max(0, fx.chime - dt);
  surface.shake(calm ? 0 : Math.sin(now * 77) * fx.shake * 20, 0);
  surface.clear("world");
  surface.box("world", { x: 0, y: 0, w, h, colour: SOIL });
  for (let c = 0; c < 49; c++) {
    const at = point(c, arena), owner = board[c];
    const colour = owner < 0 ? GRID : ctx.colourFor(owner);
    surface.box("world", { x: at.x - cw / 2 + 3, y: at.y - ch / 2 + 3, w: cw - 6, h: ch - 6, radius: 10, colour, alpha: owner < 0 ? 0.26 : 0.35 });
    surface.box("world", { x: at.x - cw / 2 + 3, y: at.y - ch / 2 + 3, w: cw - 6, h: ch - 6, radius: 10, colour, stroke: owner < 0 ? 1 : 2, alpha: 0.65 });
    if (owner >= 0) {
      surface.ellipse("world", { x: at.x - 19, y: at.y - 21, rx: 8, ry: 4, rotate: -0.65, colour });
      surface.ellipse("world", { x: at.x - 10, y: at.y - 18, rx: 7, ry: 3, rotate: 0.6, colour });
    } else surface.disc("world", { x: at.x, y: at.y, r: 2, colour: GRID });
  }
  surface.clear("actors");
  // Growing crosses show exactly which plots are threatened before they turn.
  snap.cell.forEach((cell, i) => {
    if (!snap.active[i] || !snap.root[i]) return;
    for (const c of cross(cell)) {
      const at = point(c, arena);
      surface.box("actors", { x: at.x - cw / 2 + 8, y: at.y - ch / 2 + 8, w: cw - 16, h: ch - 16, radius: 6, colour: ctx.colourFor(i), stroke: 3, alpha: 0.7 });
    }
    const at = point(cell, arena);
    surface.disc("actors", { ...at, r: 33, colour: CREAM, stroke: 2 });
    surface.arc("actors", { ...at, r: 33, from: -TAU / 4, to: -TAU / 4 + TAU * (1 - snap.root[i] / ROOT_TICKS), colour: ctx.colourFor(i), width: 7 });
  });
  // Fixed seat offsets keep co-located numbered seeds distinguishable; local seed is on top.
  const order = snap.cell.map((_, i) => i).filter(i => i !== me);
  if (me >= 0) order.push(me);
  order.forEach(i => {
    const cell = snap.cell[i];
    const at = point(cell, arena);
    const shared = snap.cell.some((c, j) => j !== i && snap.active[j] && c === cell);
    if (shared) { at.x += Math.cos(i * TAU / snap.cell.length) * 18; at.y += Math.sin(i * TAU / snap.cell.length) * 18; }
    const colour = ctx.colourFor(i), mine = i === me, alpha = snap.active[i] ? 1 : 0.35;
    const r = shared ? 17 : 22;
    surface.ellipse("actors", { x: at.x, y: at.y + 16, rx: r + 3, ry: 9, colour: "#061e17", alpha: 0.6 });
    surface.disc("actors", { ...at, r: r + 3, colour: SOIL, alpha });
    surface.disc("actors", { ...at, r, colour: snap.hurt[i] ? SNIP : colour, alpha });
    surface.ellipse("actors", { x: at.x - 6, y: at.y - 9, rx: 8, ry: 4, rotate: -0.7, colour: CREAM, alpha: 0.55 });
    surface.text("actors", { x: at.x, y: at.y + 2, value: i + 1, size: shared ? 22 : 28, family: FONT, weight: 900, align: "center", baseline: "middle", colour: SOIL });
    if (snap.lead === i) {
      surface.ellipse("actors", { x: at.x - 5, y: at.y - r - 7, rx: 10, ry: 5, rotate: 0.6, colour: CREAM });
      surface.ellipse("actors", { x: at.x + 7, y: at.y - r - 7, rx: 10, ry: 5, rotate: -0.6, colour: CREAM });
    }
    if (mine) {
      surface.disc("actors", { ...at, r: r + 6, colour: CREAM, stroke: 3 });
      const markerY = Math.min(at.y + r + 16, (Math.floor(cell / 7) + 2) * ch - 3);
      surface.poly("actors", { points: [{ x: at.x - 6, y: markerY }, { x: at.x + 6, y: markerY }, { x: at.x, y: markerY - 8 }], colour: CREAM });
      if (snap.cd[i]) surface.arc("actors", { ...at, r: r + 10, from: -TAU / 4, to: -TAU / 4 + TAU * snap.cd[i] / (i === snap.lead ? LEAD_CD : BLOOM_CD), colour, width: 3 });
    } else if (!shared) {
      surface.text("actors", { x: at.x, y: at.y + 28, value: players[i]?.name ?? "", size: Math.min(22, 11 / Math.max(0.45, surface.scale())), maxWidth: cw - 4, weight: 700, family: FONT, align: "center", baseline: "middle", colour: CREAM, outline: { colour: SOIL, width: 4 } });
    }
    if (snap.hurt[i]) {
      surface.trail("actors", { x: at.x - 10, y: at.y - 10 }, { x: at.x + 10, y: at.y + 10 }, { colour: SOIL, width: 4 });
      surface.trail("actors", { x: at.x + 10, y: at.y - 10 }, { x: at.x - 10, y: at.y + 10 }, { colour: SOIL, width: 4 });
    }
  });
  fx.rings = fx.rings.filter(e => (e.life -= dt) > 0);
  for (const e of fx.rings) {
    if (e.value) surface.text("actors", { x: e.x, y: e.y - 25 - (0.9 - e.life) * 28, value: e.value, size: 36, weight: 900, family: FONT, align: "center", colour: CREAM, outline: { colour: SOIL, width: 5 }, alpha: Math.min(1, e.life * 3) });
    else if (e.cross) surface.text("actors", { x: e.x, y: e.y - 30, value: "×", size: 48, align: "center", colour: e.colour, alpha: Math.min(1, e.life * 3) });
    else surface.disc("actors", { x: e.x, y: e.y, r: 22 + (0.5 - e.life) * (e.big ? 65 : 40), colour: e.colour, stroke: e.big ? 4 : 2, alpha: Math.min(1, e.life * 2) });
  }
  fx.bits = fx.bits.filter(e => (e.life -= dt) > 0);
  for (const e of fx.bits) {
    e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 90 * dt;
    surface.ellipse("actors", { x: e.x, y: e.y, rx: 6, ry: 3, rotate: now * 2, colour: e.colour, alpha: Math.min(1, e.life * 3) });
  }
  surface.box("actors", { x: 0, y: 0, w, h: ch - 2, colour: SOIL });
  for (let i = 0; i < HARVESTS; i++) {
    const x = 35 + i * (w - 70) / 4;
    surface.disc("actors", { x, y: 24, r: 14, colour: CREAM, stroke: i < snap.harvest ? undefined : 2, alpha: i < snap.harvest ? 1 : 0.7 });
    surface.text("actors", { x, y: 25, value: i === 4 ? "×2" : i + 1, size: i === 4 ? 16 : 19, weight: 900, family: FONT, align: "center", baseline: "middle", colour: i < snap.harvest ? SOIL : CREAM });
  }
  surface.box("actors", { x: 20, y: 48, w: w - 40, h: 19, radius: 8, colour: GRID });
  const fraction = snap.ready ? 1 - snap.ready / READY_TICKS : snap.t / HARVEST_TICKS;
  surface.box("actors", { x: 20, y: 48, w: (w - 40) * fraction, h: 19, radius: 8, colour: CREAM });
  if (fx.chime > 0) surface.box("actors", { x: 17, y: 45, w: w - 34, h: 25, radius: 10, colour: CREAM, stroke: 3, alpha: Math.min(1, fx.chime) });
  if (snap.ready) {
    surface.disc("actors", { x: w / 2, y: h / 2, r: 67, colour: SOIL });
    surface.disc("actors", { x: w / 2, y: h / 2, r: 67, colour: CREAM, stroke: 3 });
    surface.text("actors", { x: w / 2, y: h / 2, value: Math.ceil(snap.ready / 20), size: 94, family: FONT, weight: 900, align: "center", baseline: "middle", colour: CREAM });
  }
  if (me < 0) ctx.hud("Watching the garden. You get a plot in the next match.");
  else if (snap.over) ctx.hud(ctx.isHost() ? "Harvest complete. Enter or Replant opens the next garden." : "Harvest complete. Waiting for the host to replant.");
  else if (!snap.active[me]) ctx.hud("Your gardener is out of this match. Join the next planting.");
  else if (snap.ready) ctx.hud("Get ready: walk to paint. Bloom spreads; rivals can snip your root.");
  else if (snap.root[me]) ctx.hud("Rooting! A rival stepping onto your plot will snip this bloom.");
  else {
    const deadline = `${Math.ceil(snap.t / 30)}s to ${snap.harvest === 4 ? "DOUBLE " : ""}harvest · ${snap.land[me]} plots.`;
    ctx.hud(snap.cd[me] ? `${deadline} Paint a path or step onto a rooting rival.` : `${deadline} Bloom is ready — spread your cross!`);
  }
}

startGame({
  title: "Patchwork Turf", Simulation: Game, schema: defineSnapshot(SNAPSHOT), intent: INTENT,
  arena: () => ARENA, target: () => TARGET, minPlayers: 2, palette: PALETTE, nextKey: "Enter",
  bindings: {
    mx: { keys: { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 }, axis: 0 },
    my: { keys: { ArrowUp: -1, ArrowDown: 1, KeyW: -1, KeyS: 1 }, axis: 1 },
    bloom: { keys: { Space: 1, KeyX: 1 }, buttons: { 0: 1 } },
  },
  audioMap: {
    moved: { sound: "click", only: "me", gain: 0.22 },
    planted: { sound: "whoosh", gain: 0.3 },
    myPlant: { field: "planted", sound: "pop", only: "me", gain: 0.7 },
    bloomed: { sound: "pop", gain: 0.4 },
    myBloom: { field: "bloomed", sound: "powerup", only: "me", gain: 0.65 },
    snipped: { sound: "hit", gain: 0.5 },
    mySnip: { field: "snipped", sound: "lose", only: "me", gain: 0.6 },
    denied: { sound: "buzz", only: "me", gain: 0.35 },
    scored: { sound: "score", only: "me", pitch: s => 1 + s.harvest * 0.08 },
    beep: "beep", go: "go", bell: { sound: "pickup", pitch: s => 0.8 + s.harvest * 0.15 }, finished: "fanfare",
  },
  labels: {
    round: () => null,
    over(winner, info) {
      if (winner) return `${winner} wins the turf!`;
      const earned = info.snapshot?.earned ?? [];
      const best = Math.max(0, ...earned);
      const names = earned.flatMap((v, i) => v === best && info.snapshot.active[i] ? [info.players[i]?.name ?? "Gardener"] : []);
      return names.length === 1 ? `${names[0]} harvests most: ${best} points` : `Shared harvest lead: ${best} points`;
    },
    next: won => won ? "Fresh match" : "Replant",
  },
  scoreboard: (players, scores, s) => players.map((p, i) => ({
    ...p, name: `${i + 1}. ${p.name}`, alive: s ? s.active[i] : true,
    state: s?.root[i] ? "rooting" : s?.lead === i ? "leader" : "walking",
    note: !s ? "ready to plant" : !s.active[i] ? "left garden" : `${s.land[i]} plots · ${s.root[i] ? "rooting" : s.cd[i] ? "recharging" : "bloom ready"}${s.lead === i ? " · crown" : ""}`,
  })),
  onRound() { fx.bits = []; fx.rings = []; fx.shake = 0; fx.chime = 0; },
  draw,
});
