// The meeting before the first street, one step at a time: how the night goes, then the microphone and the camera.
import { el } from "../kit/panel.js";

const BEATS = [
  ["Walk", "to the door with the arrow, and ring the bell."],
  ["Read the hint", "the neighbour grumbles, and pick who steps up."],
  ["Practise once.", "It does not count, and it waits for you."],
  ["Then for real.", "Everyone else jingles along to help."],
];

const SENSES = [
  {
    sensor: "level", title: "Your microphone", turn: "Turn on the microphone",
    why: "Some neighbours want to hear you laugh. Only a number for how loud you are leaves this device, never the sound.",
    moves: "It hears you. Make some noise and watch the bar.",
  },
  {
    sensor: "motion", title: "Your camera", turn: "Turn on the camera",
    why: "Some want to see you dance. Only a number for how much you move leaves this device, never the picture.",
    moves: "It sees you. Wave and watch the bar.",
  },
];

// What the card says while a camera that is on shows no usable picture.
const PICTURE = {
  wait: "Starting the camera…",
  none: "The camera is on, but no picture arrives. Check its switch or cover, and close other programs that use it.",
  dark: "The picture is black. Is the lens covered?",
  gone: "The camera stopped. Plug it back in, then try again.",
};

// A clicked button keeps the focus, and would then take the next Enter for itself.
const letGo = (event) => { if (event.detail) event.currentTarget.blur(); };

function sense(sensors, { sensor, title, turn, why, moves }) {
  const node = el("div", "meet-step sense");
  const button = el("button", "primary wide", turn);
  button.type = "button";
  button.addEventListener("click", (event) => { letGo(event); sensors.open(sensor); });
  const fill = el("i");
  const bar = el("div", "sense-bar");
  bar.append(fill);
  const state = el("p", "sense-state");
  node.append(el("h2", "meet-title", title), el("p", "meet-why", why), button, bar, state);
  let shown = "";

  return {
    node,
    status: () => (sensors.offered() ? sensors.status(sensor) : "none"),
    frame() {
      const status = this.status();
      const got = status === "ready" ? sensors.read(sensor) : {};
      const picture = got.picture ?? "";
      if (`${status}:${picture}` !== shown) {
        shown = `${status}:${picture}`;
        node.dataset.state = status;
        node.dataset.picture = picture;
        button.hidden = (status === "ready" && picture !== "gone") || status === "opening" || status === "none";
        button.textContent = status === "denied" || status === "missing" || status === "ready" ? "Try again" : turn;
        state.textContent = status === "ready" ? PICTURE[picture] ?? moves
          : status === "opening" ? "Allow it when the browser asks."
            : status === "denied" ? "The browser said no. Allow it in the address bar, then try again."
              : status === "missing" ? "This device has none. You still play every other challenge."
                : status === "none" ? (sensors.secure() ? "This browser does not offer one to this page." : "The browser keeps it off, because this page is not on https. Open the https address, or play on the host's machine.")
                  : "Without it you jingle along on those doors.";
      }
      if (status !== "ready") return;
      const value = got[sensor] ?? 0;
      fill.style.width = `${Math.round((value / 255) * 100)}%`;
      fill.dataset.over = value >= 128 ? "1" : "0";
      const preview = sensors.element(sensor);
      if (preview && preview.parentNode !== node) node.insertBefore(preview, bar);
    },
  };
}

// `touch()` is true on a touch device; `onReady` is called when the player says they are ready.
export function createMeet(sensors, { onReady, touch = () => false }) {
  const node = el("div", "meet");

  const how = el("div", "meet-step");
  const beats = el("ol", "meet-beats");
  for (const [lead, rest] of BEATS) {
    const item = el("li");
    item.append(el("b", "", lead), el("span", "", ` ${rest}`));
    beats.append(item);
  }
  const keys = el("p", "meet-keys");
  how.append(el("h2", "meet-title", "How tonight goes"), beats, keys);

  const senses = SENSES.map((each) => sense(sensors, each));
  const steps = [how, ...senses.map((each) => each.node)];
  const dots = el("ol", "meet-dots");
  steps.forEach(() => dots.append(el("li")));

  const back = el("button", "quiet", "Back");
  back.type = "button";
  const next = el("button", "primary", "Next");
  next.type = "button";
  const nav = el("div", "meet-nav");
  nav.append(back, next);
  const wait = el("p", "meet-wait");
  // The foot stays in sight when the card is taller than the screen.
  const foot = el("div", "meet-foot");
  foot.append(nav, wait);
  node.append(dots, ...steps, foot);

  let at = 0;
  let drawn = "";
  let ready = false;
  const advance = () => {
    if (at < steps.length - 1) at += 1;
    else if (!ready) onReady();
  };
  back.addEventListener("click", (event) => { letGo(event); at = Math.max(0, at - 1); });
  next.addEventListener("click", (event) => { letGo(event); advance(); });

  return {
    node,
    // The next step, or "ready" on the last one: what the button does, for the Enter key.
    advance,
    // `left` players are not ready yet; the street starts by itself in `seconds`. A watcher has nothing to say.
    frame({ isReady, watching = false, left, seconds }) {
      ready = isReady || watching;
      for (const each of senses) each.frame();
      const last = at === steps.length - 1;
      const sensor = at > 0 ? senses[at - 1].status() : "ready";
      // On a sensor's step its own button leads until the sensor is on.
      const lead = sensor === "ready" || sensor === "none" || sensor === "missing";
      const label = last ? (watching ? "Watching" : isReady ? "Ready" : "I'm ready") : lead ? "Next" : "Skip";
      const sig = `${at}|${label}|${lead}|${ready}|${touch()}`;
      if (sig !== drawn) {
        drawn = sig;
        steps.forEach((step, i) => { step.hidden = i !== at; });
        [...dots.children].forEach((dot, i) => { dot.dataset.state = i === at ? "now" : i < at ? "done" : "todo"; });
        back.hidden = at === 0;
        next.textContent = label;
        next.className = lead ? "primary" : "quiet";
        next.disabled = last && ready;
        keys.replaceChildren(...(touch()
          ? [el("kbd", "cap", "stick"), " walks. ", el("kbd", "cap round", "RING"), " does everything else."]
          : [el("kbd", "cap", "arrow keys"), " walk. ", el("kbd", "cap", "Space"), " does everything else."]));
      }
      const text = watching ? `You are watching. The street opens when the carollers are ready, or in ${seconds} s.`
        : isReady ? (left > 0 ? `You are ready. Waiting for ${left} more.` : "Off we go.")
          : `The street opens when everyone is ready, or in ${seconds} s.`;
      if (wait.textContent !== text) wait.textContent = text;
    },
  };
}
