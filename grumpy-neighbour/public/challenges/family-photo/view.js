// Family Photo, browser half: a dance lane then a freeze lane, lamps that turn gold when still, one SNAP word.
import { live, tally as count } from "../../kit/panel.js";
import { GOLD, INK } from "../../art/theme.js";
import { cursor, lamps, lane, sign, stretch } from "../../kit/widgets.js";

const BLUR = "#ff8a5c";

const pose = (energy, holds, time) => (holds ? { armL: 2.6, armR: 2.6, bob: 0 } : energy < 60 ? { armL: 0.25, armR: 0.25, bob: 0 } : {
  armL: 2.0 + Math.sin(time * 11) * 0.9, armR: 2.0 + Math.cos(time * 9) * 0.9, bob: Math.abs(Math.sin(time * 10)) * 10, walk: true, mouth: 0.5,
});

export default {
  id: "family-photo",
  name: "Family Photo",
  hint: () => "A photo for my mantelpiece. And hold still this time, all of you.",
  how: "The models dance, then freeze together. The photographer presses the button once while everyone is still.",
  button: "SNAP",

  mount(io) {
    const state = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(state.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    let preview = null;
    let flash = 0;
    let blurred = 0;

    return {
      frame({ shared, cast, mine, surface, layer, time, dt, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const ready = status === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        const blind = got.picture === "none" || got.picture === "dark" || got.picture === "gone";
        if (ready && !hold) io.signal("motion", blind ? 0 : got.motion ?? 0);
        if (ready && !preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        const solo = cast.length === 1;
        const holds = !solo && mine?.slots.holder === 1;
        const key = io.touch ? "the round button" : "Space";
        const stand = solo ? `so ${key} stands in: hold it to dance, then tap it to snap.` : `so ${key} stands in: hold it to dance.`;
        state.set(!performs ? "" : holds ? "You hold the camera: press the button to take the photo."
          : blind ? `Your camera shows no picture, ${stand}`
            : ready ? "Your camera is on. Nothing leaves this device but how much you move."
              : status === "opening" ? "Allow the camera when the browser asks…"
                : `Your camera is off, ${stand}`);
        tally.set(`Photos ${shared.good}/${io.spec.target}` + (shared.blurred ? ` · blurred ${shared.blurred}` : ""));
        if (shared.blurred !== blurred) { blurred = shared.blurred; flash = 0.4; }
        flash = Math.max(0, flash - dt);

        const cycle = io.spec.cycles[Math.min(shared.cycle, io.spec.cycles.length - 1)];
        const span = shared.span || cycle.dance + cycle.freeze;
        const freezing = !hold && shared.mode === 1;
        lane(surface, layer, { label: hold ? "PHOTO" : freezing ? "FREEZE" : "DANCE", colour: freezing ? INK : GOLD });
        stretch(surface, layer, { from: 0, to: cycle.dance / span, colour: GOLD, alpha: 0.85 });
        cursor(surface, layer, { at: hold ? 0 : shared.cursor / span });
        const glow = shared.ready === 1 && io.spec.level < 2;
        lamps(surface, layer, { cast: cast.filter((_, i) => solo || cast[i].slots.holder !== 1), lit: (member) => member.slots.still === 1 });

        const poses = {};
        for (const member of cast) poses[member.seat] = pose(member.slots.energy, !solo && member.slots.holder === 1, time + member.seat);
        const colour = flash > 0 ? BLUR : GOLD;
        if (hold) return { say: solo ? "Dance, then press the button and freeze" : "Models dance and freeze; the photographer snaps", poses };
        if (!freezing) {
          sign(surface, layer, { text: holds ? "READY…" : "DANCE!", colour: flash > 0 ? BLUR : INK, time });
          const say = holds ? "Wait for the models to freeze" : solo ? "Dance, then press and freeze" : "Dance, then freeze together";
          return performs && (!ready || blind) && !holds ? { key: "act", say: "Hold to dance, let go to freeze", poses } : { say, poses };
        }
        if (holds || solo) {
          sign(surface, layer, { text: "SNAP!", colour, loud: glow, time });
          return { key: "act", say: solo ? "Press now, then hold still" : "Press once when all lamps are gold", now: glow || solo, poses };
        }
        sign(surface, layer, { text: "FREEZE!", colour, loud: true, time });
        return { say: "Freeze: stay still for the photo", poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
