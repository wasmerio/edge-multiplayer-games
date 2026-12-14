import { createSurface, defineSnapshot, params, startGame } from "@engine/engine.js";
import { ARENA, Game, INTENT, SNAPSHOT, PHASE, ROLE, KIT, REGISTRY } from "/game.js";
import { createStore } from "/cache.js";
import { createShowView, LAYERS } from "/show/view.js";
import { PALETTE } from "/art/theme.js";
import { doorbell } from "/art/sounds.js";
import { createStage } from "/kit/stage.js";
import { BOARD } from "/kit/widgets.js";
import { VIEW } from "/world/street.js";
import { paintTitle } from "/world/title.js";

// The lab: ?lab=doorbell&level=2 plays chosen challenges, &fake=1 plays them for you, ?lab=kit shows every prefab. Nothing is saved.
const query = new URLSearchParams(location.search);
const asked = (query.get("lab") ?? "").split(",").filter(Boolean);
const gallery = asked[0] === "kit";
const ids = asked.filter((id) => REGISTRY.some((def) => def.id === id));
const lab = ids.length ? { ids, level: Number(query.get("level")) || 0, fast: query.get("slow") !== "1" } : null;
const testing = Boolean(lab) || gallery;

let storage = null;
try { storage = window.localStorage; } catch { /* private mode: the journey lasts as long as the page */ }
const store = testing ? null : createStore(storage);

// The host carries the journey from one street to the next, or picks up the save chosen in the lobby.
let last = null;
class Hosted extends Game {
  constructor(playerCount, opts, rng) {
    // What each seat has practised carries on too, so a challenge is explained once.
    const learned = last?.learned.map((set) => [...set]);
    const met = last ? [...last.met] : null;
    super(playerCount, { ...opts, lab, learned, met, journey: lab ? null : last?.journey ?? store?.resume() }, rng);
  }
  startRound() { last = this; super.startRound(); }
}

const onTouch = () => Boolean(document.querySelector('[data-touch="on"]'));

// The street fills the stage. Where the scores do not fit beside the board they lie as a strip in the sky above it.
const stageEl = document.querySelector(".stage");
const scoresEl = document.querySelector('[data-engine="scores"]');
const upright = window.matchMedia("(max-aspect-ratio: 5/4)");
let box = null;
const measure = () => {
  const frame = stageEl.getBoundingClientRect();
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const unit = Math.min(frame.width / VIEW.w, frame.height / VIEW.h);
  const beside = (frame.width - VIEW.w * unit) / 2 + (VIEW.w - BOARD.right) * unit;
  // --scores-room: the least width, in rem, the scores need beside the board.
  const room = parseFloat(getComputedStyle(stageEl).getPropertyValue("--scores-room")) || 8.2;
  const strip = upright.matches || beside < room * rem;
  if (strip !== (stageEl.dataset.strip === "1")) { if (strip) stageEl.dataset.strip = "1"; else delete stageEl.dataset.strip; }
  const top = strip ? Math.ceil(scoresEl.getBoundingClientRect().bottom - frame.top) + 6 : 0;
  box = { w: frame.width, h: frame.height, top: Math.max(0, top) };
};
const watcher = new ResizeObserver(() => { box = null; });
watcher.observe(stageEl);
watcher.observe(scoresEl);
const layout = () => { if (!box) measure(); return box; };
// Page elements follow the scene: --u is one street unit, --top the scene's top edge, --left and --right the room beside the board.
const onFit = (fitted) => {
  const px = (units) => `${units * fitted.unit}px`;
  stageEl.style.setProperty("--u", px(1));
  stageEl.style.setProperty("--top", px(fitted.top));
  stageEl.style.setProperty("--left", px(fitted.pad + BOARD.left));
  stageEl.style.setProperty("--right", px(fitted.pad + VIEW.w - BOARD.right));
};
const view = createShowView({
  panelRoot: document.getElementById("panel"),
  barRoot: document.getElementById("street"),
  store,
  prompt: { action: document.getElementById("do"), mode: document.getElementById("mode") },
  actButton: document.querySelector(".bell"),
  options: { fake: query.get("fake") === "1", lab: Boolean(lab), autokit: query.get("autokit") === "1", gallery, now: () => Date.now(), layout, onFit, maxDensity: params.MAX_PIXEL_RATIO },
  touch: onTouch,
});

// A key typed into a field is text, and a focused button takes Enter as its own click.
const typing = (event) => /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName ?? "");
window.addEventListener("keydown", (event) => {
  if (event.repeat || typing(event)) return;
  if (event.code === "Space") view.press();
  if (event.code === "Enter" && !(event.target instanceof HTMLButtonElement) && view.enter()) event.preventDefault();
});
window.addEventListener("keyup", (event) => { if (event.code === "Space") view.release(); });
document.querySelector(".bell")?.addEventListener("pointerdown", () => view.press());
for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, () => view.release());

// The host picks where to carol: a new neighbourhood, or one this browser has saved.
function listSaves() {
  const box = document.getElementById("saves");
  const list = document.getElementById("save-list");
  const saves = store?.list() ?? [];
  if (!box || !list || !saves.length) return;
  const option = (value, text) => Object.assign(document.createElement("option"), { value, textContent: text });
  list.replaceChildren(
    option("", "A new one"),
    ...saves.map((save) => option(
      save.id,
      `${save.name}, street ${save.journey.street + 1}, ${save.stars} ★${save.party?.length ? `, with ${save.party.slice(0, 3).join(", ")}` : ""}`,
    )),
  );
  list.addEventListener("change", () => store.choose(list.value));
  box.hidden = false;
}
listSaves();

// The title scene behind the lobby, painted again when the window changes.
const lobbyEl = document.querySelector(".lobby");
const backdropEl = document.getElementById("backdrop");
if (lobbyEl && backdropEl) {
  const title = createStage(createSurface({ container: backdropEl, layers: ["sky", "scene"], pixelRatio: 1 }), { frame: VIEW, scene: "scene", maxDensity: params.MAX_PIXEL_RATIO });
  const hero = document.querySelector(".hero");
  const paint = () => {
    const frame = backdropEl.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    const tall = upright.matches;
    // On an upright screen the wordmark sits in the sky above the scene: measured in the page, which scrolls over the scene.
    const top = tall ? lobbyEl.offsetTop + hero.offsetTop + hero.offsetHeight - 10 : 0;
    title.fit({ w: frame.width, h: frame.height, top: Math.max(0, top) });
    const fitted = title.view();
    lobbyEl.style.setProperty("--u", `${fitted.unit}px`);
    lobbyEl.style.setProperty("--top", `${fitted.top * fitted.unit}px`);
    paintTitle(title, { focus: tall ? 0.62 : 0.72, open: !tall });
  };
  const repaint = new ResizeObserver(paint);
  repaint.observe(backdropEl);
  repaint.observe(hero);
}

// The engine's status line says what went wrong in its own codes: the title screen says it in words.
const REFUSED = {
  no_such_room: "No room has that code. Check it and try again.",
  room_full: "That room is full.",
  spectators_full: "That room is full.",
  already_started: "That game has already started.",
  protocol_mismatch: "This page is out of date. Reload it and try again.",
  schema_mismatch: "This page is out of date. Reload it and try again.",
};
const statusEl = document.querySelector('[data-engine="status"]');
const refusedEl = document.getElementById("refused");
if (statusEl) {
  const mark = () => {
    const text = statusEl.textContent.trim();
    const code = /^error:\s*(\w+)/i.exec(text)?.[1];
    const lost = /closed|signalling error/i.test(text);
    statusEl.dataset.state = code || lost || /^error/i.test(text) ? "error" : /connected/i.test(text) ? "ok" : "busy";
    if (!refusedEl) return;
    refusedEl.textContent = code ? REFUSED[code] ?? "That did not work. Try again." : lost ? "The connection dropped. Reload the page to try again." : "";
    refusedEl.hidden = !refusedEl.textContent;
  };
  new MutationObserver(mark).observe(statusEl, { childList: true, characterData: true, subtree: true });
  mark();
}

const note = document.getElementById("lab-note");
if (note && testing) {
  note.textContent = gallery ? "Lab: the gallery. Create a room and start." : `Lab: ${ids.join(", ")}${lab.level ? `, level ${lab.level}` : ""}. Nothing is saved.`;
  note.hidden = false;
}

const kitNote = (kit) => [kit & KIT.mic && "mic", kit & KIT.camera && "cam", kit & KIT.keyboard && "keys"].filter(Boolean).join(" · ");

const bell = doorbell();

startGame({
  title: "Grumpy Neighbour",
  Simulation: Hosted,
  schema: defineSnapshot(SNAPSHOT),
  intent: INTENT,
  palette: PALETTE,
  layers: LAYERS,
  arena: ARENA,
  // The view sizes the board in device pixels itself.
  pixelRatio: 1,
  // Space rings, knocks and jingles, so the host walks on with Enter.
  nextKey: "Enter",
  bindings: {
    mx: { keys: { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 }, axis: 0 },
    my: { keys: { ArrowUp: -1, ArrowDown: 1, KeyW: -1, KeyS: 1 }, axis: 1 },
    act: { keys: { Space: 1 }, buttons: { 0: 1 } },
  },
  audioAssets: bell ? { doorbell: bell } : {},
  audioMap: {
    mine: { sound: "pickup", field: "good", only: "me", pitch: (snap) => 1 + (snap.cheer / 255) * 0.6 },
    theirs: { sound: "blip", field: "good", only: "others", gain: 0.5, pitch: (snap, player) => 0.9 + (player % 4) * 0.15 },
    bad: { sound: "buzz", gain: 0.6 },
    beat: { sound: "thud", pitch: 1.5 },
    pulse: { sound: "click", gain: 0.45 },
    beep: "beep",
    go: "go",
    ding: bell ? { sound: "doorbell", gain: 0.9 } : { sound: "score", pitch: 0.8 },
    won: "powerup",
    wow: "fanfare",
    lost: "lose",
  },
  labels: {
    // The street bar above the board names the street; no banner for it.
    round: () => null,
    over: (winner) => (winner ? `${winner} is the star caroller` : null),
    next: () => "Next street",
  },
  scoreboard(players, scores, snap) {
    if (!snap) return players;
    const visiting = snap.ph >= PHASE.PICK && snap.ph <= PHASE.VERDICT;
    const meeting = snap.ph === PHASE.MEET;
    return players.map((player, i) => {
      const role = snap.role[i];
      const cast = visiting && role >= ROLE.CAST;
      const resting = snap.rest[i] && snap.ph <= PHASE.PICK;
      return {
        ...player,
        alive: role !== ROLE.GONE,
        state: cast || (meeting && snap.ready[i]) ? "cast" : resting ? "rest" : "",
        note: role === ROLE.GONE ? "left"
          : meeting ? [snap.ready[i] ? "ready" : "getting ready", kitNote(snap.kit[i])].filter(Boolean).join(" · ")
            : cast ? "on the porch" : resting ? "resting" : snap.ph === PHASE.KNOCK || snap.ph === PHASE.PICK ? kitNote(snap.kit[i]) : "",
      };
    });
  },
  onRound() { view.onRound(); },
  draw: (surface, snap, ctx) => view.draw(surface, snap, ctx),
});
