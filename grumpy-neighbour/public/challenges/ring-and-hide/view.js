// Ring and Hide, browser half: ring on the button, then cover the camera (or hold HIDE) until the door shuts.
import { el, live, sheet, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { cursor, lane, sign, stretch } from "../../kit/widgets.js";

sheet(new URL("./style.css", import.meta.url));

export default {
  id: "ring-and-hide",
  name: "Ring and Hide",
  hint: () => "My grandson loves ring-and-hide. I do not. Go on, then.",
  how: "Ring the bell, then hide: cover your camera with a hand before the door opens. Uncover when it shuts.",
  button: "RING",

  mount(io) {
    const note = live("line sensor");
    const tally = live("line tally");
    const performs = io.role === "cast";
    const hide = el("button", "rah-hide", io.touch ? "HOLD TO HIDE" : "HOLD TO HIDE (H)");
    let held = false;
    let covered = false;
    let base = 0;
    const set = (value) => { held = value; hide.dataset.on = value ? "1" : "0"; };
    hide.addEventListener("pointerdown", () => set(true));
    for (const type of ["pointerup", "pointerleave", "pointercancel"]) hide.addEventListener(type, () => set(false));
    const down = (event) => { if (event.key === "h" || event.key === "H") set(true); };
    const up = (event) => { if (event.key === "h" || event.key === "H") set(false); };
    if (performs) {
      io.sensors.open("motion");
      addEventListener("keydown", down);
      addEventListener("keyup", up);
    }
    io.panel.replaceChildren(note.node, tally.node, ...(performs ? [hide] : []));

    return {
      frame({ shared, cast, mine, surface, layer, hold }) {
        const ready = performs && io.sensors.status("motion") === "ready";
        const light = ready ? io.sensors.read("motion").light ?? 0 : 0;
        if (ready && (hold || base === 0 || !covered)) base = base === 0 ? light : base * 0.97 + light * 0.03;
        const dim = !ready || base < 30;
        if (!dim) covered = covered ? light < base * 0.6 : light < base * 0.4;
        else covered = false;
        if (performs && !hold) io.signal("hide", held || covered ? 255 : 0);
        note.set(!performs ? "" : dim ? "Your camera is too dim or off: hold HIDE instead." : "Your camera is on. Nothing leaves this device but how bright it is.");

        const ring = io.spec.rings[Math.min(shared.ring, io.spec.rings.length - 1)];
        const span = ring.end - ring.start;
        const shown = mine ?? cast[0];
        tally.set(count(cast, mine, (member) => `${member.slots.wins}/${io.spec.rings.length}`));
        lane(surface, layer, { label: "DOOR", colour: GOLD });
        stretch(surface, layer, { from: (ring.open - ring.start) / span, to: 1, colour: GOLD, alpha: 0.85 });
        cursor(surface, layer, { at: hold ? 0 : shared.at / span });
        const poses = {};
        for (const member of cast) poses[member.seat] = member.slots.hidden ? { armL: 2.6, armR: 2.6 } : member.slots.rung && shared.phase === 0 ? { armR: 2.2 } : {};

        if (hold) { sign(surface, layer, { text: "READY…", colour: INK }); return { say: "Ring the bell, then hide before the door opens", poses }; }
        const seen = shown?.slots.seen === 1;
        const hidden = shown?.slots.hidden === 1;
        if (!mine) { sign(surface, layer, { text: shared.phase === 1 ? "THE DOOR!" : "RINGING…", colour: INK }); return { say: "They ring, then hide", poses }; }
        if (shared.phase === 1) {
          sign(surface, layer, { text: hidden && !seen ? "HIDDEN!" : "SEEN!", colour: hidden && !seen ? GOLD : INK, loud: !hidden, time: shared.at });
          return { say: "Stay hidden until the door shuts", poses };
        }
        if (shared.phase === 2) { sign(surface, layer, { text: "UNCOVER", colour: INK }); return { say: "Uncover your camera and get ready to ring", poses }; }
        const rung = shown?.slots.rung === 1;
        sign(surface, layer, { text: rung ? "HIDE!" : "RING!", colour: GOLD, loud: true, time: shared.at });
        return rung ? { say: "Cover your camera now", poses, now: !hidden } : { key: "act", say: "Ring the bell while uncovered", poses, now: true };
      },
      unmount() {
        removeEventListener("keydown", down);
        removeEventListener("keyup", up);
      },
    };
  },
};
