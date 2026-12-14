// How Many Dancers, browser half: the number on the lane and the sign, one lamp per performer, crossed out after a dance.
import { ON_AT } from "./rules.js";
import { live } from "../../kit/panel.js";
import { GOLD, INK, NIGHT, OUTLINE, PINE } from "../../art/theme.js";
import { LANE, cursor, gauge, lane, laneX, sign, stretch } from "../../kit/widgets.js";

const MISS = "#ff8a5c";
const MID = LANE.y + LANE.h / 2;
const STILL = { armL: 0.25, armR: 0.25, bob: 0 };
const dance = (time) => ({ armL: 2.0 + Math.sin(time * 11) * 0.9, armR: 2.0 + Math.cos(time * 9) * 0.9, bob: Math.abs(Math.sin(time * 10)) * 12, walk: true, mouth: 0.5 });

// One lamp per performer: lit while dancing, crossed while sitting this round out.
function lampRow(surface, layer, cast) {
  const step = Math.min(44, LANE.w / Math.max(1, cast.length));
  const from = 400 - ((cast.length - 1) * step) / 2;
  const y = LANE.y + LANE.h + 20;
  cast.forEach((member, i) => {
    const x = from + i * step;
    const on = member.slots.on === 1;
    surface.disc(layer, { x, y, r: on ? 10 : 7, colour: member.colour, alpha: on ? 1 : 0.45, glow: on ? { colour: member.colour, blur: 12 } : undefined });
    if (member.slots.out !== 1) return;
    surface.trail(layer, { x: x - 9, y: y - 9 }, { x: x + 9, y: y + 9 }, { colour: MISS, width: 4 });
    surface.trail(layer, { x: x - 9, y: y + 9 }, { x: x + 9, y: y - 9 }, { colour: MISS, width: 4 });
  });
}

export default {
  id: "how-many-dancers",
  name: "How Many Dancers",
  hint: () => "Not all at once! I said how many.",
  how: "The number says how many of you dance in front of the camera. The rest freeze, and whoever just danced sits the next one out.",
  button: "DANCE",

  mount(io) {
    const device = live("line sensor");
    const tally = live("line tally");
    io.panel.replaceChildren(device.node, tally.node);
    const performs = io.role === "cast";
    if (performs) io.sensors.open("motion");
    let preview = null;
    const { rounds, total } = io.spec;

    return {
      frame({ shared, cast, mine, surface, layer, time, hold }) {
        const status = performs ? io.sensors.status("motion") : "closed";
        const ready = status === "ready";
        const got = ready ? io.sensors.read("motion") : {};
        if (ready) {
          if (!hold) io.signal("motion", Math.max(0, Math.min(255, Math.round(got.centre ?? got.motion ?? 0))));
          if (!preview && (preview = io.sensors.element("motion"))) io.panel.prepend(preview);
        }
        const blind = got.picture === "none" || got.picture === "dark" || got.picture === "gone";
        const button = !ready || blind;
        const stand = `so ${io.touch ? "the round button" : "Space"} stands in for it: hold it to dance.`;
        device.set(!performs ? ""
          : blind ? `Your camera shows no picture, ${stand}`
          : ready ? "Your camera is on. Dance in the middle of the picture. Nothing leaves this device but how much you move."
            : status === "opening" ? "Allow the camera when the browser asks…"
              : `Your camera is off, ${stand}`);

        const index = hold ? -1 : (shared.round ?? 0) - 1;
        const round = rounds[index];
        const count = shared.count ?? 0;
        const ok = !hold && shared.ok === 1;
        tally.set(round ? `Dancing now: ${count} · wanted: ${round.want} · right ${shared.pct ?? 0}% of the time` : "");

        lane(surface, layer, { label: "HOW MANY", colour: ok ? PINE : GOLD });
        rounds.forEach((each, i) => {
          const from = each.from / total;
          const to = (each.from + each.len) / total;
          if (each.want > 0) stretch(surface, layer, { from, to, colour: GOLD, alpha: i === index ? 0.95 : 0.45 });
          surface.text(layer, { x: laneX((from + to) / 2), y: MID, value: String(each.want), size: 18, weight: 900, align: "center", baseline: "middle", colour: each.want > 0 ? NIGHT : INK });
        });
        cursor(surface, layer, { at: hold ? 0 : (shared.cursor ?? 0) / total });
        lampRow(surface, layer, cast);
        if (mine) gauge(surface, layer, { value: mine.slots.level / 255, line: ON_AT / 255, label: "you" });

        const poses = {};
        for (const member of cast) poses[member.seat] = member.slots.on === 1 ? dance(time + member.seat) : STILL;
        if (!round) {
          if (!hold && (shared.cursor ?? 0) < rounds[0].from) sign(surface, layer, { text: "READY…", colour: INK });
          return { say: "The number says how many of you dance. Everyone else freezes.", poses };
        }
        const text = round.want === 0 ? "ALL FREEZE" : round.want === 1 ? "1 DANCER" : `${round.want} DANCERS`;
        sign(surface, layer, { text, colour: ok ? PINE : GOLD, loud: !ok, time });
        surface.text(layer, { x: 400, y: 226, value: ok ? "just right" : `${count} dancing now`, size: 16, weight: 800, align: "center", baseline: "middle", colour: ok ? PINE : INK, outline: OUTLINE });

        const solo = cast.length === 1;
        const dancing = mine?.slots.on === 1;
        const say = !mine ? `Exactly ${round.want} of them must dance`
          : mine.slots.out === 1 ? (dancing ? "You are crossed out: freeze!" : "You danced last time: sit this one out")
            : round.want === 0 ? (dancing ? "Nobody dances now: freeze!" : "Nobody dances: stay frozen")
              : ok ? (dancing ? "Just right: keep dancing" : "Just right: stay frozen")
                : count < round.want ? (solo ? "Dance: wave your arms!" : dancing ? "Keep dancing: one more is needed" : "Too few dancers: jump in!")
                  : dancing ? "Too many dancers: will you freeze?" : "Too many dancers: stay frozen";
        const now = Boolean(mine) && mine.slots.out !== 1 && !dancing && count < round.want;
        return button && mine ? { key: "act", say, now, poses } : { say, now, poses };
      },
      unmount() { preview?.remove(); },
    };
  },
};
