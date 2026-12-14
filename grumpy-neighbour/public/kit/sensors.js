// Sensors: one contract for every way a player performs.
//   open(options) resolves to "ready", "denied" or "missing"; read() gives named numbers; close() lets go.
// Nothing a sensor hears or sees leaves the device: a challenge sends only the numbers it names.
import { KIT } from "../challenges/contract.js";

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const media = () => (typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function" ? navigator.mediaDevices : null);
// A machine without the device is not a player who said no.
const refusal = (error) => (error?.name === "NotFoundError" || error?.name === "OverconstrainedError" ? "missing" : "denied");

// Loudness in dB of the samples from..to.
function loudness(samples, from, to) {
  let sum = 0;
  for (let i = from; i < to; i++) sum += samples[i] * samples[i];
  return 20 * Math.log10(Math.sqrt(sum / (to - from)) + 1e-7);
}

// The loudest 5 ms in dB: a clap is over before a frame is.
function sharpest(samples) {
  let peak = -140;
  for (let from = 0; from + 256 <= samples.length; from += 256) peak = Math.max(peak, loudness(samples, from, from + 256));
  return peak;
}

// The pitch in Hz of a clear tone from 70 to 1000 Hz, or 0: the first high peak of the normalised square difference.
function pitchOf(samples, rate, slow, curve) {
  // A voice needs no more than 12 kHz, and a phone has no time for more.
  const step = Math.max(1, Math.round(rate / 12000));
  const size = Math.floor(samples.length / step);
  let mean = 0;
  for (let i = 0; i < size; i++) {
    slow[i] = 0;
    for (let k = 0; k < step; k++) slow[i] += samples[i * step + k];
    mean += slow[i] / size;
  }
  // A microphone can sit off zero.
  for (let i = 0; i < size; i++) slow[i] -= mean;
  const pace = rate / step;
  const low = Math.floor(pace / 1000);
  const high = Math.min(Math.ceil(pace / 70), size >> 1);
  const span = Math.min(384, size - high - 1);
  const start = size - span - high - 1;
  let own = 0;
  for (let j = 0; j < span; j++) own += slow[start + j] * slow[start + j];
  let other = own;
  for (let lag = 1; lag <= high + 1; lag++) {
    other += slow[start + lag + span - 1] ** 2 - slow[start + lag - 1] ** 2;
    let both = 0;
    for (let j = 0; j < span; j++) both += slow[start + j] * slow[start + j + lag];
    curve[lag] = (2 * both) / (own + other + 1e-12);
  }
  // The peaks before the first dip below zero are the sound matching itself.
  let lag = 1;
  while (lag <= high && curve[lag] > 0) lag += 1;
  let best = 0;
  for (let i = lag; i <= high; i++) best = Math.max(best, curve[i]);
  if (best < 0.8) return 0;
  // The first peak near the best is the note; the later ones are its octaves below.
  while (curve[lag] < best * 0.9) lag += 1;
  while (lag <= high && curve[lag + 1] > curve[lag]) lag += 1;
  if (lag < low || lag > high || curve[lag] < 0.8) return 0;
  const bend = curve[lag - 1] - 2 * curve[lag] + curve[lag + 1];
  return pace / (lag + (bend ? (0.5 * (curve[lag - 1] - curve[lag + 1])) / bend : 0));
}

const middle = (values) => [...values].sort((a, b) => a - b)[(values.length - 1) >> 1];
// Quarter-tones from 55 Hz as 1: 110 Hz is 25, 220 Hz is 49, 440 Hz is 73.
const quarterTone = (hz) => Math.max(1, Math.min(255, 1 + Math.round(24 * Math.log2(hz / 55))));

// The microphone: loudness as `level` (about 0 in a quiet room, past 128 for a raised voice) and `raw`, then `pitch`, `voiced`, `hiss` and `claps`.
function levelSensor() {
  let stream = null;
  let context = null;
  let analyser = null;
  let buffer = null;
  let slow = null;
  let curve = null;
  let level = 0;
  let heardAt = 0;
  let floor = null;
  let clapAt = 0;
  let clearAt = 0;
  let tones = [];
  let heard = { pitch: 0, voiced: 0, hiss: 0, claps: 0 };
  // The heavy half, at most once in 30 ms however many views read.
  const listen = (db, now) => {
    const peak = sharpest(buffer);
    let { claps } = heard;
    // A clap is 14 dB over the floor of the last moments, and not the echo of the one before.
    if (floor !== null && peak > -40 && peak - floor > 14 && now - clapAt > 130) {
      claps = (claps + 1) % 256;
      clapAt = now;
      floor = peak;
    } else floor = floor === null ? peak : floor + (peak - floor) * (1 - Math.exp((heardAt - now) / 75));
    floor = Math.max(floor, -70);
    const hz = db > -48 ? pitchOf(buffer, context.sampleRate, slow, curve) : 0;
    if (now - clearAt > 150) tones = [];
    if (hz) { tones = [...tones.slice(-4), hz]; clearAt = now; }
    heard = { pitch: hz ? quarterTone(middle(tones)) : 0, voiced: hz ? 1 : 0, hiss: !hz && db > -42 ? 1 : 0, claps };
    heardAt = now;
  };
  return {
    async open() {
      if (analyser) return "ready";
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!media() || !Context) return "missing";
      try {
        stream = await media().getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      } catch (error) { return refusal(error); }
      context = new Context();
      context.resume?.().catch(() => {});
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      context.createMediaStreamSource(stream).connect(analyser);
      buffer = new Float32Array(analyser.fftSize);
      slow = new Float32Array(analyser.fftSize);
      curve = new Float32Array(analyser.fftSize);
      return "ready";
    },
    read() {
      if (!analyser) return { level: 0, raw: 0, pitch: 0, voiced: 0, hiss: 0, claps: 0 };
      analyser.getFloatTimeDomainData(buffer);
      // Loudness is of the newest 1024 samples.
      const db = loudness(buffer, buffer.length - 1024, buffer.length);
      // -60 dB is silence, -15 dB is loud. Up at once, down slowly: a laugh comes in bursts.
      const raw = clamp01((db + 60) / 45) * 255;
      level = raw > level ? raw : level * 0.93 + raw * 0.07;
      const now = performance.now();
      if (now - heardAt >= 30) listen(db, now);
      return { level: Math.round(level), raw: Math.round(raw), ...heard };
    },
    close() {
      stream?.getTracks().forEach((track) => track.stop());
      context?.close().catch(() => {});
      stream = context = analyser = buffer = slow = curve = floor = null;
      level = heardAt = clapAt = clearAt = 0;
      tones = [];
      heard = { pitch: 0, voiced: 0, hiss: 0, claps: 0 };
    },
  };
}

// Where each pixel of the small picture lies in the mirrored 4 by 3 preview: its zone, its halves, the middle, and the middle third.
function layout(W, H, wide, high) {
  const parts = new Int8Array(W * H * 4).fill(-1);
  const sizes = new Uint16Array(17);
  const heart = new Uint8Array(W * H);
  const w = Math.min(1, (high * 4) / (wide * 3));
  const h = Math.min(1, (wide * 3) / (high * 4));
  for (let i = 0; i < W * H; i++) {
    const u = 0.5 - (((i % W) + 0.5) / W - 0.5) / w;
    const v = 0.5 + ((Math.floor(i / W) + 0.5) / H - 0.5) / h;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
    parts[i * 4] = Math.floor(v * 3) * 4 + Math.floor(u * 4);
    parts[i * 4 + 1] = u < 0.5 ? 12 : 13;
    parts[i * 4 + 2] = v < 0.5 ? 14 : 15;
    if (Math.abs(u - 0.5) < 0.25 && Math.abs(v - 0.5) < 0.25) parts[i * 4 + 3] = 16;
    for (let k = i * 4; k < i * 4 + 4; k++) if (parts[k] >= 0) sizes[parts[k]] += 1;
    heart[i] = Math.abs(u - 0.5) < 1 / 6 && Math.abs(v - 0.5) < 1 / 6 ? 1 : 0;
  }
  return { parts, sizes, heart };
}

// The strong colour of a pixel: 1 red, 2 green, 3 blue, and 0 for grey, dark, skin and the hues between.
function tint(r, g, b) {
  const max = Math.max(r, g, b);
  const span = max - Math.min(r, g, b);
  if (max < 70 || span < max * 0.5) return 0;
  const hue = max === r ? (g - b) / span : max === g ? 2 + (b - r) / span : 4 + (r - g) / span;
  return hue > -0.33 && hue < 0.23 ? 1 : hue > 1.33 && hue < 2.75 ? 2 : hue > 3.25 && hue < 4.33 ? 3 : 0;
}

// An eighth of a picture, or of a part of it, changing between two looks is a full dance.
const share = (changed, size) => (size ? clamp01(changed / size / 0.12) * 255 : 0);
// Up at once, down slowly.
const follow = (was, seen) => (seen > was ? seen : was * 0.7 + seen * 0.3);
const still = (picture) => ({ motion: 0, picture, zones: new Array(12).fill(0), left: 0, right: 0, top: 0, bottom: 0, centre: 0, light: 0, red: 0, green: 0, blue: 0 });

// How much the camera picture changes, 0 to 255: about 0 for a statue, past 128 for a dance. Also by zone and half of the mirrored preview, with its light and colours.
function motionSensor() {
  const W = 32;
  const H = 24;
  // How long a camera may show black, or nothing, before the next one is tried: a slow camera needs seconds for its first frame.
  const DARK_MS = 2500;
  const SILENT_MS = 5000;
  let stream = null;
  let video = null;
  let pen = null;
  let preview = null;
  let mirror = null;
  let last = null;
  let motion = 0;
  let sampledAt = 0;
  let openedAt = 0;
  let dark = false;
  let found = false;
  let rest = null;
  let swapping = false;
  let map = null;
  let mapFor = "";
  let bright = 0;
  let tints = [0, 0, 0, 0];
  const areas = new Float32Array(17);
  // Counts every open and close, so an answer that comes back late knows it is late.
  let life = 0;
  const told = () => ({
    motion: Math.round(motion), picture: dark ? "dark" : "ok", zones: Array.from(areas.subarray(0, 12), (each) => Math.round(each)),
    left: Math.round(areas[12]), right: Math.round(areas[13]), top: Math.round(areas[14]), bottom: Math.round(areas[15]), centre: Math.round(areas[16]),
    light: bright, red: tints[1], green: tints[2], blue: tints[3],
  });
  const forget = () => {
    motion = bright = 0;
    areas.fill(0);
    tints = [0, 0, 0, 0];
  };
  const track = () => stream?.getVideoTracks()[0] ?? null;
  const stop = (old) => old?.getTracks().forEach((each) => each.stop());
  // An unplugged camera keeps its last frame on the video.
  const ended = () => Boolean(video) && track()?.readyState !== "live";
  // A camera can be on and send nothing.
  const live = () => Boolean(video && !ended() && video.readyState >= 2 && video.videoWidth > 0);
  const show = (next) => {
    stream = next;
    video.srcObject = next;
    video.play().catch(() => {});
    openedAt = performance.now();
    last = null;
    dark = false;
    forget();
  };
  // A machine can have a second camera behind a closed lid or shutter: each is tried once, the browser's choice first and last.
  const swap = async () => {
    swapping = true;
    const mine = life;
    try {
      const first = track()?.getSettings().deviceId;
      if (!rest) {
        const others = (await media().enumerateDevices()).filter((each) => each.kind === "videoinput" && each.deviceId && each.deviceId !== first).map((each) => each.deviceId);
        if (mine !== life) return;
        rest = others.length && first ? [...others, first] : others;
      }
      const id = rest.shift();
      if (id) {
        stop(stream);
        const next = await media().getUserMedia({ video: { deviceId: { exact: id } } });
        if (mine === life) show(next); else stop(next);
      }
    } catch { if (mine === life) openedAt = performance.now(); } finally { if (mine === life) swapping = false; }
  };
  // The middle of the camera's picture, cut to the preview's shape.
  const paint = () => {
    const w = Math.min(video.videoWidth, (video.videoHeight * preview.width) / preview.height);
    const h = Math.min(video.videoHeight, (video.videoWidth * preview.height) / preview.width);
    mirror.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, preview.width, preview.height);
  };
  return {
    async open() {
      if (video && !ended()) return "ready";
      if (!media()) return "missing";
      const mine = ++life;
      let next = null;
      try {
        // A size asked for here would pick the camera by its sizes, over the one the player chose in the browser.
        next = await media().getUserMedia({ video: { facingMode: "user" } });
      } catch (error) { return refusal(error); }
      if (mine !== life) { stop(next); return "closed"; }
      if (!video) {
        video = Object.assign(document.createElement("video"), { muted: true, playsInline: true });
        // A video that leaves the page is paused for good: this one stays on it, unseen, and the preview is a picture of it.
        video.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
        document.body.append(video);
        pen = Object.assign(document.createElement("canvas"), { width: W, height: H }).getContext("2d", { willReadFrequently: true });
      }
      stop(stream);
      show(next);
      rest = null;
      found = swapping = false;
      return "ready";
    },
    ended,
    // Whether this camera has shown the player: what makes it a camera to cast for.
    seen: () => live() && found,
    // Painted on every read, wherever it is put and however often it is moved.
    element() {
      if (video && !preview) {
        preview = Object.assign(document.createElement("canvas"), { width: 320, height: 240, className: "preview" });
        mirror = preview.getContext("2d");
      }
      return preview;
    },
    // `picture` says what the camera shows: "wait" while it starts, "none", "dark" (a covered lens), "gone" (unplugged) or "ok".
    read() {
      if (!video) return still("none");
      if (swapping) return still("wait");
      const lost = ended();
      // A phone pauses the video when the page goes to the background.
      if (!lost && video.paused) video.play().catch(() => {});
      const now = performance.now();
      const waited = now - openedAt;
      // A phone's other camera faces away, and its front one is easily under a thumb: only a desk looks further.
      if (!found && rest?.length !== 0 && hasKeyboard() && (lost || (live() ? dark && waited > DARK_MS : waited > SILENT_MS))) {
        swap();
        return still("wait");
      }
      if (lost) return still("gone");
      if (!live()) return still(waited < SILENT_MS ? "wait" : "none");
      if (preview?.isConnected) paint();
      if (now - sampledAt < 60) return told();
      sampledAt = now;
      const shape = `${video.videoWidth}x${video.videoHeight}`;
      if (shape !== mapFor) { map = layout(W, H, video.videoWidth, video.videoHeight); mapFor = shape; }
      pen.drawImage(video, 0, 0, W, H);
      const data = pen.getImageData(0, 0, W, H).data;
      const luma = new Uint8Array(W * H);
      const hues = [0, 0, 0, 0];
      let light = 0;
      for (let i = 0; i < luma.length; i++) {
        luma[i] = (data[i * 4] * 3 + data[i * 4 + 1] * 6 + data[i * 4 + 2]) / 10;
        light += luma[i];
        if (map.heart[i]) hues[tint(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])] += 1;
      }
      dark = light / luma.length < 12;
      found ||= !dark;
      bright = Math.round(light / luma.length);
      const core = Math.max(1, hues[0] + hues[1] + hues[2] + hues[3]);
      tints = hues.map((count) => Math.round((count / core) * 255));
      if (last) {
        let changed = 0;
        const hits = new Uint16Array(17);
        for (let i = 0; i < luma.length; i++) {
          if (Math.abs(luma[i] - last[i]) <= 18) continue;
          changed += 1;
          for (let k = i * 4; k < i * 4 + 4; k++) if (map.parts[k] >= 0) hits[map.parts[k]] += 1;
        }
        motion = follow(motion, share(changed, luma.length));
        for (let k = 0; k < 17; k++) areas[k] = follow(areas[k], share(hits[k], map.sizes[k]));
      }
      last = luma;
      return told();
    },
    close() {
      life += 1;
      stop(stream);
      video?.remove();
      preview?.remove();
      stream = video = pen = preview = mirror = last = rest = map = null;
      mapFor = "";
      forget();
      dark = found = swapping = false;
    },
  };
}

// How far a target text is typed. A wrong key does not move on. Opening it again starts a new text.
function textSensor() {
  let target = "";
  let typed = 0;
  let wrong = 0;
  let field = null;
  const key = (char) => {
    if (typed >= target.length) return;
    if (char.toLowerCase() === target[typed]) typed += 1; else wrong += 1;
  };
  const onKey = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target === field) return;
    // A key that names no character (a test harness sends the code as the key) is read by its position.
    const char = event.key.length === 1 ? event.key : event.code === "Space" ? " " : /^Key([A-Z])$/.exec(event.code)?.[1] ?? "";
    if (char) key(char);
  };
  return {
    reopens: true,
    async open({ target: text = "" } = {}) {
      target = text.toLowerCase();
      typed = 0;
      wrong = 0;
      window.removeEventListener("keydown", onKey);
      window.addEventListener("keydown", onKey);
      return "ready";
    },
    // A phone has no keys: its keyboard comes up for this field.
    element() {
      if (!field) {
        field = Object.assign(document.createElement("input"), { type: "text", className: "typing", autocomplete: "off", spellcheck: false, placeholder: "tap here to type" });
        field.setAttribute("autocapitalize", "off");
        field.setAttribute("aria-label", "Type here");
        field.addEventListener("input", () => { for (const char of field.value) key(char); field.value = ""; });
      }
      return field;
    },
    read: () => ({ typed, wrong, next: target[typed] ?? "" }),
    close() {
      window.removeEventListener("keydown", onKey);
      field?.remove();
      field = null;
      target = "";
      typed = 0;
    },
  };
}

const MAKERS = {
  tap: () => ({ open: async () => "ready", read: () => ({}), close() {} }),
  level: levelSensor,
  motion: motionSensor,
  text: textSensor,
};

const hasKeyboard = () => !(typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);

export function createSensors() {
  const made = new Map();
  const status = new Map();
  const get = (name) => {
    if (!made.has(name) && MAKERS[name]) made.set(name, MAKERS[name]());
    return made.get(name) ?? null;
  };
  return {
    // The kit bitmask the host casts by: a microphone that is on, a camera that has shown the player, a keyboard.
    kit() {
      const camera = status.get("motion") === "ready" ? get("motion") : null;
      // Asked every frame: this keeps the camera's own checks going while no view shows it.
      camera?.read();
      return (status.get("level") === "ready" ? KIT.mic : 0) | (camera?.seen() ? KIT.camera : 0) | (hasKeyboard() ? KIT.keyboard : 0);
    },
    // Whether the browser offers a microphone and a camera to this page at all, and if not, why.
    offered: () => Boolean(media()),
    secure: () => typeof isSecureContext === "undefined" || isSecureContext,
    // Starts the sensor, asking for permission when it needs one. status(name) follows it. A refused one can be tried again.
    open(name, options) {
      const sensor = get(name);
      if (!sensor) { status.set(name, "missing"); return; }
      const now = status.get(name);
      // A camera that was unplugged is opened again.
      const gone = now === "ready" && sensor.ended?.();
      if ((now === "ready" || now === "opening") && !sensor.reopens && !gone) return;
      status.set(name, "opening");
      const settle = (result) => { if (made.get(name) === sensor) status.set(name, result); };
      sensor.open(options).then(settle, () => settle("denied"));
    },
    // "closed", "opening", "ready", "denied" or "missing".
    status: (name) => status.get(name) ?? "closed",
    read: (name) => (status.get(name) === "ready" ? get(name).read() : {}),
    element: (name) => get(name)?.element?.() ?? null,
    any: () => made.size > 0,
    closeAll() {
      for (const sensor of made.values()) sensor.close();
      made.clear();
      status.clear();
    },
  };
}
