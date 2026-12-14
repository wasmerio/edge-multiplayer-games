// The show, browser half: the street through the stage, the cards through the panel, the play phase through the challenge's view.
import { REGISTRY } from "../challenges/index.js";
import { KIT, kitOf, readPlayer, readShared } from "../challenges/contract.js";
import { viewOf } from "../challenges/views.js";
import { house } from "../art/house.js";
import { puppet } from "../art/puppet.js";
import { DISPLAY, GOLD, GRUMPY, INK, OUTLINE, PALETTE, PINE, WARM } from "../art/theme.js";
import { TAU, approach, clamp01, createGlide, createParticles } from "../kit/motion.js";
import { card, createPanel, el } from "../kit/panel.js";
import { sign } from "../kit/widgets.js";
import { createSensors } from "../kit/sensors.js";
import { createStage } from "../kit/stage.js";
import { DELIGHTED_AT, HAPPY_AT, HOUSES, MOOD, stars } from "../world/journey.js";
import { lookOf, neighbourhoodName, streetName } from "../world/looks.js";
import { STREET, VIEW, gateX } from "../world/street.js";
import { cameraTarget, drawStreet, paintSky } from "../world/view.js";
import { createMeet } from "./meet.js";
import { BEAT, CHEER, NO_CHALLENGE, PHASE, ROLE, TICK_HZ, TRIAL_LEVEL, TRIAL_PASS, specFor } from "./rules.js";

export const LAYERS = ["sky", "scene", "hud"];
const CATEGORY = { voice: "Voice", body: "Body", fingers: "Fingers", brain: "Brain" };
const VERDICT = [
  null,
  { title: "Still grumpy.", says: "is still grumpy", line: "Not this time.", tone: "grumpy" },
  { title: "Happy!", says: "is happy!", line: "The lights come on.", tone: "happy" },
  { title: "Delighted!", says: "is delighted!", line: "The whole house glows, and they hum along.", tone: "delighted" },
];
const METER = { x: 200, y: 40, w: 400, h: 18 };
const CLOCK = { x: 640, y: 49 };
const PRESS_HOLD_MS = 100;

const needsOf = (def) => {
  const kit = kitOf(def);
  return [kit & KIT.mic && "a microphone", kit & KIT.camera && "a camera", kit & KIT.keyboard && "a keyboard"].filter(Boolean).join(" and ");
};
// What a device still has to turn on for a challenge: the sensor to open and the words on its button.
const SWITCHES = [[KIT.mic, "level", "Turn on the microphone"], [KIT.camera, "motion", "Turn on the camera"]];
// Whether the flawless player ever presses the action button: a challenge played on its panel never does.
const pressesAct = (def, spec) => {
  try { for (let tick = 0; tick < 2400; tick += 1) if (def.perfect(spec, tick, 0)?.act) return true; } catch { return true; }
  return false;
};
const kitLine = (def) => (needsOf(def) ? `Needs ${needsOf(def)}.` : "Needs nothing but the bell button.");
const MODE = { [PHASE.TRIAL]: ["practice", "Practice round · does not count"], [PHASE.BRIEF]: ["real", "Real round · this one counts"], [PHASE.PLAY]: ["real", "Real round · this one counts"] };

export function createShowView({ panelRoot, barRoot, prompt = null, actButton = null, store, options = {}, touch = () => false }) {
  const actName = () => (touch() ? "the round button" : "Space");
  const panel = createPanel(panelRoot);
  const sensors = createSensors();
  const particles = createParticles();
  const glide = createGlide();
  const meet = createMeet(sensors, { onReady: () => { fx.readied = true; }, touch });
  const clock = options.now ?? (() => 0);
  const fx = { time: 0, verdict: null, painted: false, cam: null, knock: 0, meter: 0, hop: new Map(), last: [], walked: [], moving: [], mounted: null, want: false, added: false, down: false, downAt: -1e9, send: null, readied: false, ready: false, said: null, steps: null, guide: "", beat: 0, span: { key: "", max: 1 }, hud: "", bar: "", shake: 0 };
  let stage = null;

  function unmount(ctx) {
    if (!fx.mounted) return;
    fx.mounted.handle.unmount?.();
    // No value of this try may reach the next one.
    fx.mounted.def.signals.forEach((_, k) => ctx.intent(`s${k}`, 0));
    if (options.fake) fx.want = false;
    fx.mounted = null;
    fx.said = null;
  }

  function effects(snap, ctx) {
    const gate = gateX(snap.house);
    if (ctx.events("beat").length) fx.knock = 1;
    if (ctx.events("pulse").length) fx.beat = 1;
    for (const event of ctx.events("good")) {
      fx.hop.set(event.player, 0.25);
      particles.burst(event.snapshot.x[event.player], event.snapshot.y[event.player] - 74, { count: 6, speed: 90, life: 0.4, colours: [ctx.colourFor(event.player), INK], size: 2.5 });
    }
    for (const event of ctx.events("bad")) fx.hop.set(event.player, -0.2);
    if (ctx.events("wow").length) { particles.burst(gate, 150, { count: 44, speed: 280, life: 1.3, colours: PALETTE, size: 4 }); fx.shake = 0.35; }
    if (ctx.events("won").length) particles.burst(gate, 170, { count: 18, speed: 170, life: 0.9, colours: [WARM, INK] });
    if (ctx.events("lost").length) particles.burst(gate - 64, 168, { count: 9, speed: 50, life: 0.9, colours: [GRUMPY], gravity: -30, size: 5 });
  }

  // The verdict keeps going while it is on screen: confetti off the roof, the cheer earned rising from the cast.
  function celebrate(snap, ctx, dt) {
    fx.time = ctx.time();
    if (snap.ph !== PHASE.VERDICT) { fx.verdict = null; return; }
    const key = `${snap.street}:${snap.house}`;
    if (fx.verdict?.key !== key) fx.verdict = { key, since: fx.time, drop: 0 };
    const mood = snap.hm[snap.house] & 3;
    const gate = gateX(snap.house);
    fx.verdict.drop -= dt;
    if (mood >= MOOD.HAPPY && fx.verdict.drop <= 0) {
      fx.verdict.drop = mood === MOOD.DELIGHTED ? 0.12 : 0.4;
      const x = gate - 150 + ((fx.time * 977) % 300);
      particles.burst(x, 70 + ((fx.time * 131) % 50), { count: mood === MOOD.DELIGHTED ? 5 : 2, speed: 70, life: 1.4, colours: mood === MOOD.DELIGHTED ? PALETTE : [WARM, INK], size: 4 });
    }
    const age = fx.time - fx.verdict.since;
    if (age > 2.2) return;
    const earned = `+${CHEER[mood] ?? 0} ♥`;
    const scale = Math.max(0.45, Math.min(1, stage.scale()));
    snap.role.forEach((role, i) => {
      if (role < ROLE.CAST) return;
      stage.add(600, (s, l) => s.text(l, {
        x: snap.x[i], y: snap.y[i] - 110 - age * 26, value: earned, size: 24 / scale, weight: 900, align: "center",
        colour: mood >= MOOD.HAPPY ? GOLD : GRUMPY, outline: OUTLINE, alpha: clamp01(2.2 - age),
      }));
    });
  }

  // Cosmetic poses: a hop on a good knock, a flinch on a bad one, a walk cycle while moving.
  function poseOf(snap, i, dt) {
    const hop = fx.hop.get(i) ?? 0;
    const cast = snap.role[i] >= ROLE.CAST;
    const performing = cast && snap.ph >= PHASE.TRIAL && snap.ph <= PHASE.VERDICT;
    const pose = {
      bob: hop > 0 ? Math.sin((hop / 0.25) * Math.PI) * 9 : 0,
      walk: fx.moving[i],
      armR: hop > 0 ? 2.5 : performing ? 0.9 : 0.25,
      armL: hop < 0 ? 1.6 : snap.role[i] === ROLE.SUPPORT && hop > 0 ? 2.5 : 0.25,
      mouth: hop > 0 ? 0.8 : 0,
    };
    if (snap.ph === PHASE.VERDICT && snap.role[i] !== ROLE.GONE) {
      // The party takes the verdict in: a jump for joy, a small cheer, or a slump.
      const mood = snap.hm[snap.house] & 3;
      const t = fx.time + i * 0.37;
      if (mood === MOOD.DELIGHTED) return { ...pose, bob: Math.abs(Math.sin(t * 9)) * (cast ? 16 : 9), armL: 2.7 + Math.sin(t * 9) * 0.3, armR: 2.7 - Math.sin(t * 9) * 0.3, mouth: 1 };
      if (mood === MOOD.HAPPY) return { ...pose, bob: Math.abs(Math.sin(t * 6)) * 6, armR: 2.5, mouth: 0.7 };
      return { ...pose, bob: -2, armL: 0.05, armR: 0.05, mouth: 0 };
    }
    // A challenge moves its performers: what the microphone and the camera pick up is seen on the caroller.
    const acted = performing ? fx.said?.poses?.[i] : null;
    return acted ? { ...pose, ...acted } : pose;
  }

  function drawHud(surface, snap, ctx, def) {
    const time = ctx.time();
    surface.clear("hud");
    const key = `${snap.ph}:${snap.street}:${snap.house}`;
    if (fx.span.key !== key) fx.span = { key, max: Math.max(1, snap.t) };
    fx.span.max = Math.max(fx.span.max, snap.t);

    // The hud's origin is the frame every screen shows; `whole` is the screen around it.
    const view = stage.view();
    const whole = { x: -view.pad, y: -view.top, w: view.w, h: view.h };
    // While a challenge runs its board lies over the house: the house steps back, the carollers stay lit.
    if (snap.ph === PHASE.TRIAL || snap.ph === PHASE.PLAY) {
      const tint = snap.ph === PHASE.TRIAL ? "10, 34, 44" : "8, 12, 28";
      surface.box("hud", { x: whole.x, y: whole.y, w: whole.w, h: view.top + 310, colour: { linear: [0, whole.y, 0, 310], stops: [[0, `rgba(${tint}, 0.82)`], [0.75, `rgba(${tint}, 0.62)`], [1, `rgba(${tint}, 0)`]] } });
    }
    if (snap.ph === PHASE.TRIAL) {
      // The practice bar has one mark: get this far and the real round starts.
      fx.meter = approach(fx.meter, snap.cheer / 255, 10, ctx.dt());
      const x = METER.x + METER.w * TRIAL_PASS;
      surface.box("hud", { x: METER.x, y: METER.y, w: METER.w, h: METER.h, radius: 9, colour: "rgba(8, 12, 28, 0.72)" });
      if (fx.meter > 0.01) surface.box("hud", { x: METER.x, y: METER.y, w: Math.max(18, METER.w * fx.meter), h: METER.h, radius: 9, colour: fx.meter >= TRIAL_PASS ? PINE : INK, alpha: 0.9 });
      surface.box("hud", { x: METER.x, y: METER.y, w: METER.w, h: METER.h, radius: 9, colour: INK, stroke: 2, alpha: 0.8, dash: [6, 5] });
      surface.trail("hud", { x, y: METER.y - 4 }, { x, y: METER.y + METER.h + 4 }, { colour: INK, width: 2 });
      surface.text("hud", { x, y: METER.y - 8, value: "✓", size: 18, weight: 800, align: "center", colour: fx.meter >= TRIAL_PASS ? PINE : INK, outline: OUTLINE });
      surface.text("hud", { x: METER.x, y: METER.y - 8, value: "PRACTICE", size: 14, weight: 800, colour: INK, outline: OUTLINE });
    } else if (snap.ph === PHASE.PLAY || snap.ph === PHASE.VERDICT) {
      fx.meter = approach(fx.meter, snap.cheer / 255, 10, ctx.dt());
      const fill = fx.meter >= DELIGHTED_AT ? GOLD : fx.meter >= HAPPY_AT ? WARM : GRUMPY;
      surface.box("hud", { x: METER.x, y: METER.y, w: METER.w, h: METER.h, radius: 9, colour: "rgba(8, 12, 28, 0.72)" });
      if (fx.meter > 0.01) surface.box("hud", { x: METER.x, y: METER.y, w: Math.max(18, METER.w * fx.meter), h: METER.h, radius: 9, colour: fill, glow: fx.meter >= DELIGHTED_AT ? { colour: GOLD, blur: 16 } : undefined });
      surface.box("hud", { x: METER.x, y: METER.y, w: METER.w, h: METER.h, radius: 9, colour: INK, stroke: 2, alpha: 0.8 });
      // Two marks: where the neighbour turns happy, and where they are delighted.
      for (const [at, glyph] of [[HAPPY_AT, "☺"], [DELIGHTED_AT, "★"]]) {
        const x = METER.x + METER.w * at;
        surface.trail("hud", { x, y: METER.y - 4 }, { x, y: METER.y + METER.h + 4 }, { colour: INK, width: 2 });
        surface.text("hud", { x, y: METER.y - 8, value: glyph, size: 18, align: "center", colour: fx.meter >= at ? GOLD : INK, outline: OUTLINE });
      }
    } else {
      fx.meter = 0;
    }

    if (snap.ph === PHASE.KNOCK || snap.ph === PHASE.PICK || snap.ph === PHASE.TRIAL || snap.ph === PHASE.PLAY) {
      const left = clamp01(snap.t / fx.span.max);
      surface.disc("hud", { x: CLOCK.x, y: CLOCK.y, r: 22, colour: "rgba(8, 12, 28, 0.72)" });
      surface.arc("hud", { x: CLOCK.x, y: CLOCK.y, r: 16, from: -TAU / 4, to: -TAU / 4 + TAU * left, colour: left < 0.25 ? "#ff8a5c" : INK, width: 6 });
    }

    // The door is further down the street than the screen shows: point the way.
    if (snap.ph === PHASE.WALK && gateX(snap.house) - stage.cam() > view.w - 20) {
      for (let i = 0; i < 3; i++) {
        const x = VIEW.w + view.pad - 110 + i * 26;
        const lit = 0.3 + 0.7 * clamp01(1 - Math.abs(((time * 2.4) % 3) - i));
        surface.poly("hud", { points: [{ x, y: 205 }, { x: x + 16, y: 225 }, { x, y: 245 }], colour: GOLD, stroke: 7, closed: false, alpha: lit });
      }
    }

    if (snap.ph === PHASE.MEET) {
      surface.box("hud", { ...whole, colour: "rgba(8, 12, 28, 0.62)" });
    }
    // A practice round glows at the edges of the screen, so nobody takes it for the real one.
    if (snap.ph === PHASE.TRIAL) {
      const edge = 46;
      const fade = (x0, y0, x1, y1) => ({ linear: [x0, y0, x1, y1], stops: [[0, "rgba(79, 209, 181, 0.42)"], [1, "rgba(79, 209, 181, 0)"]] });
      surface.box("hud", { x: whole.x, y: whole.y, w: edge, h: whole.h, colour: fade(whole.x, 0, whole.x + edge, 0) });
      surface.box("hud", { x: whole.x + whole.w - edge, y: whole.y, w: edge, h: whole.h, colour: fade(whole.x + whole.w, 0, whole.x + whole.w - edge, 0) });
      surface.box("hud", { x: whole.x, y: whole.y, w: whole.w, h: edge, colour: fade(0, whole.y, 0, whole.y + edge) });
      surface.box("hud", { x: whole.x, y: whole.y + whole.h - edge, w: whole.w, h: edge, colour: fade(0, whole.y + whole.h, 0, whole.y + whole.h - edge) });
    }
    if (snap.ph === PHASE.BRIEF) {
      surface.text("hud", { x: VIEW.w / 2, y: 96, value: "NOW FOR REAL", size: 40, weight: 900, family: DISPLAY, align: "center", baseline: "middle", colour: GOLD, outline: { colour: "rgba(8, 12, 28, 0.9)", width: 7 } });
    }
    if (snap.ph === PHASE.BRIEF && snap.t <= 90 && snap.t > 0) {
      const beat = 1 - ((snap.t - ctx.tickFraction()) % 30) / 30;
      surface.text("hud", {
        x: VIEW.w / 2, y: 190, value: Math.ceil(snap.t / 30), size: 120 + (1 - beat) * 30, weight: 900, family: DISPLAY,
        align: "center", baseline: "middle", colour: GOLD, outline: { colour: "rgba(8, 12, 28, 0.9)", width: 9 },
      });
    }
    return def;
  }

  function showPanel(snap, ctx, def, view) {
    const me = ctx.seat();
    const houseKey = `${snap.seed}:${snap.street}:${snap.house}`;
    const look = lookOf(snap.seed, snap.street, snap.house);
    const everyone = snap.cn >= snap.role.filter((role) => role !== ROLE.GONE).length;
    fx.meeting = snap.ph === PHASE.MEET;
    const without = me >= 0 && Boolean(def) && !canPlay(snap, def, me);

    if (snap.ph === PHASE.MEET) {
      panel.show("meet", () => meet.node);
      meet.frame({
        isReady: me >= 0 && snap.ready[me], watching: me < 0,
        left: snap.role.filter((role, i) => role !== ROLE.GONE && !snap.ready[i]).length,
        seconds: Math.ceil(snap.t / TICK_HZ),
      });
    } else if (snap.ph === PHASE.KNOCK && def) {
      panel.show(`knock:${houseKey}:${view ? 1 : 0}:${without ? 1 : 0}`, () => switches(def, without, card({
        tone: "hint", kicker: `${CATEGORY[def.category]} · ${"★".repeat(snap.lvl)}`, title: `${look.name} grumbles…`,
        lines: [view ? `“${view.hint()}”` : "…", kitLine(def), everyone ? "Everyone plays." : snap.cn === 1 ? "One caroller steps up." : `${snap.cn} carollers step up.`,
          without ? `Without ${needsOf(def)} you jingle along on this one.` : null],
      })));
    } else if (snap.ph === PHASE.PICK) {
      panel.show(`pick:${houseKey}:${view ? 1 : 0}:${without ? 1 : 0}`, () => switches(def, without, card({
        tone: "pick", kicker: "Who steps up?", title: snap.cn === 1 ? "One caroller onto the glowing mat" : `${snap.cn} carollers onto the glowing mats`,
        lines: [def && view ? `“${view.hint()}”` : null, def ? kitLine(def) : null, "Whoever performed last time rests. If nobody volunteers, the nearest are picked."],
      })));
    } else if (snap.ph === PHASE.TRIAL || snap.ph === PHASE.PLAY) {
      if (!fx.mounted) panel.clear();
    } else if (snap.ph === PHASE.DONE) {
      const cheered = snap.hm.filter((packed) => (packed & 3) >= MOOD.HAPPY).length;
      const saved = store?.live();
      panel.show(`done:${houseKey}:${ctx.winner() ?? -1}`, () => card({
        tone: "recap", kicker: streetName(snap.seed, snap.street), title: `${cheered} of ${HOUSES} neighbours cheered up`,
        lines: [
          ctx.winner() >= 0 ? `Star caroller: ${ctx.players()[ctx.winner()]?.name ?? "?"}.` : null,
          saved ? `Saved in this browser: ${neighbourhoodName(snap.seed)}, ${stars(saved)} stars so far.` : null,
        ],
      }));
    } else {
      // Walking, the countdown and the verdict are told by the board and the prompt alone.
      panel.clear();
    }
  }

  // A player whose microphone or camera is off can still turn it on at the door.
  function switches(def, without, node) {
    if (!without || !sensors.offered()) return node;
    for (const [bit, sensor, label] of SWITCHES) {
      if (!(kitOf(def) & bit) || sensors.status(sensor) === "ready") continue;
      const button = el("button", "quiet", label);
      button.type = "button";
      button.addEventListener("click", () => sensors.open(sensor));
      node.append(button);
    }
    return node;
  }

  function showBar(snap) {
    const sig = `${snap.seed}:${snap.street}:${snap.house}:${snap.ph === PHASE.DONE}:${snap.hm.join(",")}`;
    if (sig === fx.bar || !barRoot) return;
    fx.bar = sig;
    const pips = el("ol", "pips");
    snap.hm.forEach((packed, i) => {
      const pip = el("li", "pip", i === HOUSES - 1 ? "★" : String(i + 1));
      pip.dataset.mood = String(packed & 3);
      if (i === snap.house && snap.ph !== PHASE.DONE) pip.dataset.now = "1";
      pips.append(pip);
    });
    const where = el("span", "where");
    where.append(el("span", "hood", `${neighbourhoodName(snap.seed)} · `), el("span", "road", `Street ${snap.street + 1}, ${streetName(snap.seed, snap.street)}`));
    barRoot.replaceChildren(where, pips);
  }

  // Whether this seat's device has what the challenge needs. The lab asks for nothing.
  const canPlay = (snap, def, seat) => options.lab || !def || (snap.kit[seat] & kitOf(def)) === kitOf(def);

  // What this player should do now: the step of the loop, one instruction with its key, one line of detail.
  function guide(snap, ctx, def, view) {
    const me = ctx.seat();
    const look = lookOf(snap.seed, snap.street, snap.house);
    const base = { button: "RING", live: false, mode: MODE[snap.ph] ?? null };
    if (me < 0) return { ...base, text: "You are watching", detail: "You get a caroller of your own at the next street." };
    const cast = snap.role[me] >= ROLE.CAST;
    const seconds = Math.ceil(snap.t / TICK_HZ);
    switch (snap.ph) {
      case PHASE.MEET: {
        const left = snap.role.filter((role, i) => role !== ROLE.GONE && !snap.ready[i]).length;
        if (snap.ready[me]) return { ...base, text: left ? `Ready! Waiting for ${left} more` : "Off we go", tone: "go", button: "READY", read: true, detail: "You can still turn your microphone and camera on." };
        return { ...base, text: "Read how tonight goes", tone: "go", live: true, button: "NEXT", read: true, detail: "Then turn your microphone and camera on." };
      }
      case PHASE.WALK:
        if (Math.abs(snap.x[me] - gateX(snap.house)) <= STREET.door) {
          return {
            ...base, key: "act", text: "Ring the bell", tone: "go", live: true,
            detail: snap.t > 0 ? `Or wait: it rings by itself in ${seconds} s.` : "The bell brings the rest of the party along.",
          };
        }
        return { ...base, key: "move", text: `Walk to ${look.name}'s door`, detail: snap.house === HOUSES - 1 ? "The last house, and the grumpiest on the street." : `House ${snap.house + 1} of ${HOUSES}. The door with the arrow is next.` };
      case PHASE.KNOCK:
        return { ...base, text: "Read the hint", detail: "Decide together who is right for this one." };
      case PHASE.PICK:
        if (!canPlay(snap, def, me)) return { ...base, text: `This one needs ${needsOf(def)}: you jingle along`, detail: `Someone who has one on steps onto a mat. ${seconds} s left.` };
        if (snap.rest[me]) return { ...base, text: "You just performed: sit this one out", detail: `Someone else steps onto a mat. ${seconds} s left.` };
        if (cast) return { ...base, text: "Stay on the mat: you are stepping up", tone: "go", detail: "Hold still for a moment." };
        return { ...base, key: "move", text: "Stand on a glowing mat to volunteer", detail: `In ${seconds} s the nearest carollers are picked.` };
      case PHASE.TRIAL:
        // Before the first try nothing moves: this is the time to read how it works.
        if (snap.hold && snap.aux === 0) {
          if (!cast) return { ...base, text: "They are getting ready", button: "WATCH", read: true, detail: "The card says what they are about to do. In the real round you jingle along." };
          if (snap.ready[me]) return { ...base, text: "Ready!", tone: "go", button: view?.button ?? "GO", read: true, detail: snap.cn > 1 ? `Waiting for the others: ${snap.role.filter((role, i) => role >= ROLE.CAST && snap.ready[i]).length} of ${snap.cn} are ready.` : "Here it comes." };
          return { ...base, key: "act", text: "Press when you are ready", tone: "go", live: true, button: "READY", read: true, detail: "Read the card first. Nothing starts before you press." };
        }
        if (cast) {
          return {
            ...base, key: fx.said?.key, text: fx.said?.say ?? def?.verb ?? "", tone: "go", live: true, now: Boolean(fx.said?.now), button: view?.button ?? "GO", unused: fx.mounted?.presses === false,
            detail: `Practice: this one does not count. Get the bar past ✓ and the real one starts. ${seconds} s left.`,
          };
        }
        return { ...base, text: "They are practising", button: "WATCH", detail: "Watch how it goes. In the real round you jingle along." };
      case PHASE.BRIEF:
        if (cast) return { ...base, text: `For real now: ${def?.verb ?? ""}`, tone: "go", button: view?.button ?? "GO", detail: view?.how ?? "" };
        return { ...base, text: "Get ready to jingle along", button: "JINGLE", detail: "Press on every tick while they perform: it adds to the cheer." };
      case PHASE.PLAY:
        if (cast) {
          return {
            ...base, key: fx.said?.key, text: fx.said?.say ?? def?.verb ?? "", tone: "go", live: true, now: Boolean(fx.said?.now), button: view?.button ?? "GO", unused: fx.mounted?.presses === false,
            detail: "Fill the bar past ☺ to cheer them up, past ★ to delight them.",
          };
        }
        return { ...base, key: "act", text: "Jingle on every tick to help", live: true, button: "JINGLE", detail: "Each jingle on the beat adds a little to the bar." };
      case PHASE.VERDICT:
        return {
          ...base, text: `${look.name} ${(VERDICT[snap.hm[snap.house] & 3] ?? VERDICT[MOOD.GRUMPY]).says}`,
          tone: (snap.hm[snap.house] & 3) >= MOOD.HAPPY ? "go" : "",
          detail: `${(VERDICT[snap.hm[snap.house] & 3] ?? VERDICT[MOOD.GRUMPY]).line} ${snap.house < HOUSES - 1 ? "" : "That was the last house on this street."}`.trim(),
        };
      default:
        if (ctx.isHost()) return { ...base, key: "next", text: "Walk on to the next street", detail: "The neighbourhood is saved in this browser." };
        return { ...base, text: "Waiting for the host to walk on", detail: "The neighbourhood is saved in this browser." };
    }
  }

  const keycap = (key, button) => {
    const onTouch = touch();
    if (key === "act") return el("kbd", onTouch ? "cap round" : "cap", onTouch ? button : "Space");
    if (key === "move") return el("kbd", "cap", onTouch ? "stick" : "arrow keys");
    return el("kbd", "cap", onTouch ? "Next street" : "Enter");
  };

  function showGuide(g, ctx) {
    if (prompt) {
      const sig = `${g.key ?? ""}|${g.text}|${g.tone ?? ""}|${g.button}|${touch()}`;
      if (sig !== fx.guide) {
        fx.guide = sig;
        prompt.action.dataset.tone = g.tone ?? "";
        prompt.action.replaceChildren(...(g.key ? [keycap(g.key, g.button)] : []), el("span", "say", g.text));
      }
      // The moment to act: the instruction swells.
      const now = g.now ? "1" : "0";
      if (prompt.action.dataset.now !== now) prompt.action.dataset.now = now;
      const read = g.read ? "1" : "0";
      if (prompt.action.dataset.read !== read) prompt.action.dataset.read = read;
      if (prompt.mode) {
        const mode = g.mode?.[0] ?? "";
        if (prompt.mode.dataset.mode !== mode) { prompt.mode.dataset.mode = mode; prompt.mode.textContent = g.mode?.[1] ?? ""; prompt.mode.hidden = !mode; }
      }
    }
    if (actButton) {
      if (actButton.textContent !== g.button) actButton.textContent = g.button;
      const live = g.live ? "on" : "off";
      if (actButton.dataset.live !== live) actButton.dataset.live = live;
      const unused = g.unused ? "on" : "off";
      if (actButton.dataset.unused !== unused) actButton.dataset.unused = unused;
    }
    if (g.detail !== fx.hud) { fx.hud = g.detail; ctx.hud(g.detail); }
  }

  // Plays a flawless caroller for this seat: the lab's way to watch a challenge without the sensor.
  function fake(snap, ctx, me) {
    const { def, spec } = fx.mounted;
    const place = snap.role[me] - ROLE.CAST;
    if (snap.hold) { fx.want = place >= 0 && snap.aux === 0 && !snap.ready[me] && Math.floor(ctx.time() * 4) % 2 === 0; return; }
    const now = snap.ct + (ctx.isHost() ? 0 : 4);
    if (place < 0) { fx.want = snap.ph === PHASE.PLAY && now % BEAT < 2; return; }
    fx.want = [now - 1, now, now + 1].some((tick) => tick >= 0 && def.perfect(spec, tick, place).act);
    const named = def.perfect(spec, now, place);
    def.signals.forEach((name, k) => ctx.intent(`s${k}`, named[name] || 0));
  }

  function play(surface, snap, ctx, def, view) {
    const me = ctx.seat();
    const trial = snap.ph === PHASE.TRIAL;
    if ((!trial && snap.ph !== PHASE.PLAY) || !def || !view) {
      unmount(ctx);
      return;
    }
    // Every practice try mounts the view anew, so each one starts clean.
    const key = `challenge:${trial ? `trial${snap.aux}` : "play"}:${snap.seed}:${snap.street}:${snap.house}`;
    if (fx.mounted?.key !== key) {
      unmount(ctx);
      const spec = specFor(def, snap.seed, snap.street, snap.house, trial ? TRIAL_LEVEL : snap.lvl, snap.cn);
      const root = el("div", "challenge");
      root.dataset.id = def.id;
      const presses = pressesAct(def, spec);
      // Before the first practice try the panel says what this challenge is.
      const intro = trial && snap.aux === 0
        ? card({ tone: "practice", kicker: "Practice round · does not count", title: view.name ?? def.verb, lines: [view.how, needsOf(def) ? `You play it with ${needsOf(def)}.` : presses ? "You play it with the one button." : "You play it on the panel: tap or click."] })
        : null;
      const wrap = el("div", "challenge-wrap");
      if (intro) wrap.append(intro);
      wrap.append(root);
      panel.show(key, () => wrap);
      const role = me < 0 ? "watch" : snap.role[me] >= ROLE.CAST ? "cast" : "support";
      const io = {
        def, spec, trial, panel: root, role, seat: me, place: role === "cast" ? snap.role[me] - ROLE.CAST : -1, sensors, touch: touch(),
        // A sensor value on its way to the host. The lab's fake player sends its own.
        signal: (name, value) => {
          const k = def.signals.indexOf(name);
          if (k >= 0 && role === "cast" && !options.fake) ctx.intent(`s${k}`, Math.max(0, Math.min(255, Math.round(value) || 0)));
        },
      };
      fx.mounted = { key, def, spec, intro, presses, handle: view.mount(io) };
    }
    const players = ctx.players();
    const cast = snap.role.map((role, seat) => ({ seat, place: role - ROLE.CAST })).filter((each) => each.place >= 0).sort((a, b) => a.place - b.place)
      .map(({ seat, place }) => ({ seat, place, name: players[seat]?.name ?? "", colour: ctx.colourFor(seat), slots: readPlayer(def, snap, seat) }));
    fx.said = fx.mounted.handle.frame({
      snap, shared: readShared(def, snap), cast, mine: cast.find((member) => member.seat === me) ?? null,
      surface, layer: "hud", time: ctx.time(), dt: ctx.dt(), hold: snap.hold,
    }) ?? null;
    if (fx.mounted.intro && !snap.hold) { fx.mounted.intro.remove(); fx.mounted.intro = null; }
    // Before the first try the card in the middle of the screen does the talking.
    if (snap.hold && snap.aux > 0) sign(surface, "hud", { text: "ONCE MORE", colour: INK });
    if (options.fake && me >= 0) fake(snap, ctx, me);
  }

  function gallery(surface, ctx) {
    const time = ctx.time();
    // Four houses are wider than the board: the gallery pans back and forth.
    stage.camera((Math.sin(time * 0.6) + 1) * 135);
    const look = lookOf(7, 0, 0);
    [0, 1, 2, 3].forEach((mood, i) => stage.add(10, (s, l) => house(s, l, { x: 130 + i * 262, look: { ...look, number: mood }, mood, finale: i === 3, time })));
    const poses = [{ walk: true }, { armR: 2.5, bob: 6, mouth: 0.8 }, { armL: 1.6 }, { armL: 2.5, armR: 2.5, mouth: 1 }, {}];
    poses.forEach((pose, i) => stage.add(200, (s, l) => puppet(s, l, { x: 140 + i * 195, y: 400, colour: PALETTE[i], pose, me: i === 0, dim: i === 4, time })));
    stage.flush();
    surface.clear("hud");
    panel.show("gallery", () => [
      card({ tone: "hint", kicker: "Fingers · ★★", title: "Hint card", lines: ["“A flavour line.”", "Needs nothing but the bell button.", "One caroller steps up."] }),
      card({ tone: "brief", kicker: "Brief", title: "Knock it back", lines: ["How it is played."] }),
      card({ tone: "grumpy", kicker: "Verdict", title: "Still grumpy." }),
      card({ tone: "happy", kicker: "Verdict", title: "Happy!" }),
      card({ tone: "delighted", kicker: "Verdict", title: "Delighted!" }),
      card({ tone: "recap", kicker: "Recap", title: "3 of 4 neighbours cheered up" }),
    ]);
  }

  // A press stays on the wire for PRESS_HOLD_MS from its start, so a tap shorter than a tick reaches the host once.
  function carry() {
    const add = fx.want || fx.down || clock() - fx.downAt < PRESS_HOLD_MS;
    if (add !== fx.added && fx.send) { fx.added = add; fx.send("act", add ? 1 : 0); }
    return add;
  }

  return {
    // Enter walks through the meeting's steps. True when it did.
    enter() { if (fx.meeting) meet.advance(); return fx.meeting; },
    // Called by the page when the button goes down and up: a key, a touch, a click.
    press() {
      if (fx.meeting) { meet.advance(); return; }
      fx.down = true;
      fx.downAt = clock();
      carry();
    },
    // The engine lets go of a touch button at once; the carry holds a short press on.
    release() { fx.down = false; if (carry()) fx.send?.("act", 1); },

    onRound() {
      fx.painted = false;
      fx.cam = null;
      fx.hop.clear();
      fx.last = [];
      glide.reset();
      particles.clear();
    },

    // The engine's surface is fitted to the screen first; everything after it draws in street units.
    draw(surface, snap, ctx) {
      stage ??= createStage(surface, { frame: VIEW, scene: "scene", maxDensity: options.maxDensity });
      const box = options.layout?.() ?? { w: VIEW.w, h: VIEW.h, top: 0 };
      if (stage.fit(box)) { fx.painted = false; options.onFit?.(stage.view()); }
      const view = stage.view();
      stage.begin({ sky: [0, 0], scene: [0, view.top], hud: [view.pad, view.top] });
      try { this.frame(stage.surface, snap, ctx); } finally { stage.end(); }
    },

    frame(surface, snap, ctx) {
      const dt = ctx.dt();
      const me = ctx.seat();
      if (!fx.painted) { fx.painted = true; surface.clear("sky"); paintSky(surface, "sky", snap.seed, stage.view()); }
      if (options.gallery) { gallery(surface, ctx); showGuide({ text: "The gallery", button: "RING", detail: "Every prefab and card in every state." }, ctx); return; }

      // A guest's positions are blended by the engine every frame; the host's own are glided here.
      const shown = ctx.isHost() ? { ...snap, ...glide.at(snap.k, snap.x, snap.y, snap.ph === PHASE.DONE ? 1 : ctx.tickFraction()) } : snap;
      const target = cameraTarget(shown, me, stage.view().w);
      fx.cam = fx.cam === null || Math.abs(target - fx.cam) > 900 ? target : approach(fx.cam, target, 5, dt);
      stage.camera(fx.cam);

      effects(snap, ctx);
      fx.knock = Math.max(0, fx.knock - dt * 5);
      fx.shake = Math.max(0, fx.shake - dt);
      surface.shake(Math.sin(ctx.time() * 80) * fx.shake * 16, Math.cos(ctx.time() * 64) * fx.shake * 16);
      for (const [seat, left] of fx.hop) {
        const next = left > 0 ? left - dt : left + dt;
        if (Math.sign(next) !== Math.sign(left)) fx.hop.delete(seat); else fx.hop.set(seat, next);
      }
      // The walk cycle outlasts a frame in which nothing moved.
      fx.moving = shown.x.map((x, i) => {
        const was = fx.last[i];
        const moved = was && Math.abs(x - was.x) + Math.abs(shown.y[i] - was.y) > 0.05;
        fx.walked[i] = moved ? 0.12 : Math.max(0, (fx.walked[i] ?? 0) - dt);
        fx.last[i] = { x, y: shown.y[i] };
        return fx.walked[i] > 0;
      });

      fx.beat = Math.max(0, fx.beat - dt * 3);
      drawStreet({ stage, snap: shown, ctx, time: ctx.time(), knock: fx.knock, beat: fx.beat, ringWith: touch() ? "RING" : "SPACE", poses: (i) => poseOf(snap, i, dt) });
      celebrate(shown, ctx, dt);
      particles.draw(stage, dt);
      stage.flush();

      const def = snap.ch !== NO_CHALLENGE ? REGISTRY[snap.ch] ?? null : null;
      const view = def ? viewOf(def.id) : null;
      drawHud(surface, snap, ctx, def);
      // A challenge view that throws must not stop the host's frame: it is reported once and the show goes on.
      try { play(surface, snap, ctx, def, view); } catch (error) { if (fx.failed !== def?.id) { fx.failed = def?.id; console.error(error); } }
      showPanel(snap, ctx, def, view);
      showBar(snap);

      showGuide(guide(snap, ctx, def, view), ctx);
      // The party sees what kit each player brings when it picks a caroller.
      if (options.autokit && !fx.autokit) { fx.autokit = true; sensors.open("level"); sensors.open("motion"); }
      if (me >= 0) ctx.intent("kit", sensors.kit());
      fx.send = ctx.intent;
      carry();
      // Ready is said by the meeting's own button and taken back when the meeting is over.
      if (!fx.meeting) fx.readied = false;
      if (me >= 0 && fx.readied !== fx.ready) { fx.ready = fx.readied; ctx.intent("ready", fx.ready ? 1 : 0); }
      store?.track(snap, { party: ctx.players().map((player) => player.name), host: ctx.players()[0]?.name ?? "", now: options.now?.() ?? 0 });
    },
  };
}
