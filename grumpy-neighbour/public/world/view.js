// Draws the street: sky, houses, the party. Everything comes from the snapshot on screen.
import { house } from "../art/house.js";
import { puppet } from "../art/puppet.js";
import { fir, hash, lamp, sky, snowfall, snowman } from "../art/scenery.js";
import { GOLD, INK, OUTLINE } from "../art/theme.js";
import { TAU, pulse } from "../kit/motion.js";
import { PHASE, ROLE } from "../show/rules.js";
import { HOUSES } from "./journey.js";
import { lookOf } from "./looks.js";
import { LENGTH, STREET, VIEW, gateX, spots } from "./street.js";

export const HORIZON = 300;
const PLOT = 150;

// Painted once per street and screen size. The moon keeps to the left, clear of a challenge's board.
export const paintSky = (surface, layer, seed, view) => sky(surface, layer, { seed, view, horizon: HORIZON, floor: VIEW.h, moon: { x: view.w * 0.14, y: view.top + 150 } });

// Where the camera wants to be: on the gate during a visit, on the local player during the walk.
export function cameraTarget(snap, seat, width) {
  const visiting = snap.ph >= PHASE.KNOCK && snap.ph <= PHASE.VERDICT;
  let focus = gateX(snap.house);
  if (!visiting) {
    const seats = seat >= 0 ? [seat] : snap.x.map((_, i) => i).filter((i) => snap.role[i] !== ROLE.GONE);
    focus = seats.length ? seats.reduce((sum, i) => sum + snap.x[i], 0) / seats.length + 90 : focus;
  }
  // The street's ends stay half a frame from the middle of the screen, however wide the screen is.
  return Math.max(VIEW.w / 2, Math.min(LENGTH - VIEW.w / 2, focus)) - width / 2;
}

// Firs, lamps and a snowman between the houses: the same on every peer, from the seed.
function props(stage, seed, street, time) {
  const from = Math.floor((stage.cam() - 200) / PLOT);
  const to = Math.ceil((stage.cam() + stage.view().w + 200) / PLOT);
  for (let k = from; k <= to; k++) {
    const x = k * PLOT + (hash(seed + street, k) - 0.5) * 60;
    let near = Infinity;
    for (let i = 0; i < HOUSES; i++) near = Math.min(near, Math.abs(x - gateX(i)));
    if (near < 190) continue;
    const pick = hash(seed + street * 7, k + 0.3);
    const y = HORIZON + 2 + hash(k, seed) * 10;
    if (near < 260 && pick < 0.6) stage.add(5, (s, l) => lamp(s, l, { x, y: y + 4, time }));
    else if (pick > 0.9) stage.add(6, (s, l) => snowman(s, l, { x, y: y + 12 }));
    else stage.add(4 + (y - HORIZON) / 20, (s, l) => fir(s, l, { x, y, size: 0.8 + hash(k, street) * 0.7 }));
  }
}

export function drawStreet({ stage, snap, ctx, time, knock, beat = 0, ringWith = "SPACE", poses }) {
  const me = ctx.seat();
  const players = ctx.players();
  // Words on the board grow on a small screen and keep their size on a large one.
  const scale = Math.max(0.45, Math.min(1, stage.scale()));
  const view = stage.view();

  // The trodden path, and marks on it that give the walk a sense of speed.
  stage.add(0, (s, l) => s.box(l, { x: stage.cam() - 20, y: STREET.top - 6, w: view.w + 40, h: STREET.bottom - STREET.top + 26, colour: "rgba(132, 151, 187, 0.2)" }));
  for (let x = Math.floor(stage.cam() / 120) * 120; x < stage.cam() + view.w + 120; x += 120) {
    stage.add(1, (s, l) => s.ellipse(l, { x, y: 436, rx: 26, ry: 4, colour: "rgba(120, 140, 175, 0.35)" }));
    stage.add(1, (s, l) => s.ellipse(l, { x: x + 60, y: 312, rx: 20, ry: 3, colour: "rgba(120, 140, 175, 0.3)" }));
  }
  props(stage, snap.seed, snap.street, time);
  stage.add(950, (s, l) => snowfall(s, l, { left: stage.cam(), top: -view.top, w: view.w, h: view.h, time }));

  for (let i = 0; i < HOUSES; i++) {
    const x = gateX(i);
    if (!stage.visible(x, 260)) continue;
    const mood = snap.hm[i] & 3;
    const active = i === snap.house && snap.ph !== PHASE.DONE;
    const look = lookOf(snap.seed, snap.street, i);
    stage.add(10, (s, l) => house(s, l, { x, look, mood, active: active && snap.ph >= PHASE.KNOCK, finale: i === HOUSES - 1, knock: active ? knock : 0, time }));
    // A name gives way to the board from practice to verdict, and fades towards the corners, which belong to the page.
    const near = Math.max(0, Math.min(1, 1.6 - Math.abs(x - stage.cam() - view.w / 2) / 200));
    if (near > 0 && snap.ph !== PHASE.DONE && !(active && snap.ph >= PHASE.TRIAL && snap.ph <= PHASE.VERDICT)) stage.add(11, (s, l) => s.text(l, {
      x, y: 34, value: look.name, size: 15 / scale, weight: 700, align: "center", colour: INK, outline: OUTLINE, alpha: (active ? 1 : 0.6) * near,
    }));
    if (active && snap.ph === PHASE.WALK) {
      // The next gate: a bobbing marker on the pavement.
      const lift = pulse(time, 1.2) * 8;
      stage.add(12, (s, l) => s.poly(l, { points: [{ x: x - 16, y: 276 - lift }, { x: x + 16, y: 276 - lift }, { x, y: 296 - lift }], colour: GOLD, glow: { colour: GOLD, blur: 14 } }));
      // The doormat: stand here and press the button to ring.
      stage.add(2, (s, l) => s.ellipse(l, { x, y: 336, rx: STREET.door, ry: 20, colour: GOLD, alpha: 0.3 + pulse(time, 1.2) * 0.3, glow: { colour: GOLD, blur: 18 } }));
      const mine = me >= 0 ? { x: snap.x[me], y: snap.y[me] } : null;
      if (mine && Math.abs(mine.x - x) <= STREET.door) {
        const lift = pulse(time, 2) * 5;
        stage.add(600, (s, l) => {
          const w = 74 / scale;
          const h = 26 / scale;
          s.box(l, { x: mine.x - w / 2, y: mine.y - 104 - h - lift, w, h, radius: 7 / scale, colour: GOLD, glow: { colour: GOLD, blur: 14 } });
          s.text(l, { x: mine.x, y: mine.y - 104 - h / 2 - lift, value: ringWith, size: 14 / scale, weight: 800, align: "center", baseline: "middle", colour: "#1c2340" });
        });
      }
    }
    if (active && snap.ph === PHASE.PICK) {
      spots(i, snap.cn).forEach((spot, j) => {
        const held = snap.role.some((role) => role === ROLE.CAST + j);
        stage.add(3, (s, l) => s.ellipse(l, { x: spot.x, y: spot.y + 2, rx: 26, ry: 10, colour: GOLD, alpha: held ? 0.95 : 0.4 + pulse(time, 2) * 0.3, glow: { colour: GOLD, blur: 16 } }));
        // A free mat says what it is for; a taken one fills a ring while the volunteer holds still.
        if (held) stage.add(4, (s, l) => s.arc(l, { x: spot.x, y: spot.y - 30, r: 44, from: -TAU / 4, to: -TAU / 4 + (TAU * snap.aux) / 255, colour: GOLD, width: 5 }));
        else stage.add(600, (s, l) => s.text(l, { x: spot.x, y: spot.y - 24 - pulse(time, 2) * 4, value: "STAND HERE", size: 13 / scale, weight: 800, align: "center", colour: GOLD, outline: OUTLINE }));
      });
    }
  }

  const names = [];
  snap.x.forEach((x, i) => {
    const role = snap.role[i];
    if (role === ROLE.GONE || !stage.visible(x, 60)) return;
    const y = snap.y[i];
    const pose = poses(i);
    stage.add(100 + y, (s, l) => puppet(s, l, { x, y, colour: ctx.colourFor(i), pose, me: i === me, dim: snap.rest[i] && snap.ph <= PHASE.PICK, time: time + i }));
    // A crowd's names pile up: past four players only a small cast is named; the scoreboard has the rest.
    if (i !== me && (players.length <= 4 || (role >= ROLE.CAST && snap.cn <= 4))) names.push({ x, y: y + 8, value: players[i]?.name ?? "" });
    // The beat a supporter jingles on: a ring that closes on their own caroller.
    if (i === me && role === ROLE.SUPPORT && snap.ph === PHASE.PLAY && beat > 0) {
      stage.add(99 + y, (s, l) => s.ellipse(l, { x, y: y + 2, rx: 24 + beat * 22, ry: 8 + beat * 8, colour: GOLD, stroke: 3, alpha: beat }));
    }
    if (snap.rest[i] && snap.ph <= PHASE.PICK) {
      stage.add(102 + y, (s, l) => s.text(l, { x: x + 16, y: y - 84, value: "phew", size: 12 / scale, colour: INK, outline: OUTLINE }));
    }
  });
  // Names of carollers who stand close drop a line each, so none is printed over another.
  const line = 14 / scale;
  const placed = [];
  for (const name of names.sort((a, b) => a.x - b.x)) {
    const half = (name.value.length * 3.4 + 4) / scale;
    while (placed.some((other) => Math.abs(other.x - name.x) < other.half + half && Math.abs(other.y - name.y) < line)) name.y += line;
    placed.push({ ...name, half });
    stage.add(500, (s, l) => s.text(l, { x: name.x, y: name.y, value: name.value, size: 12 / scale, align: "center", baseline: "top", colour: "#1c2340", weight: 600 }));
  }
}
