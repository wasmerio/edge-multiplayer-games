// The bot `node scripts/play.mjs` plays with: it walks to the door and rings, volunteers in turn, and
// plays any challenge through that challenge's own perfect(), with a few misses on the later seats.
const typing = { at: -1, since: 0 };

export default function bot(snap, info) {
  const { PHASE, ROLE, REGISTRY, BEAT, STREET, NO_CHALLENGE, TRIAL_LEVEL, gateX, spots, specFor } = info.game;
  const me = info.seat;
  const x = snap.x[me];
  const y = snap.y[me];
  const walkTo = (tx, ty) => ({ ArrowLeft: tx - x < -5, ArrowRight: tx - x > 5, ArrowUp: ty - y < -4, ArrowDown: ty - y > 4 });

  // Before the first street everyone says they are ready.
  if (snap.ph === PHASE.MEET) return { Space: !snap.ready[me] && info.step % 8 < 3 };
  if (snap.ph === PHASE.WALK) {
    // Each seat has its own place at the door, so eight do not walk as one.
    const gate = gateX(snap.house);
    const keys = walkTo(gate - 60 + (me % 4) * 40, STREET.top + 30 + (me > 3 ? 50 : 0) + (me % 2) * 12);
    // At the door, with the party at the gate, ring the bell: a press, then a release.
    const gathered = snap.x.every((px, i) => snap.role[i] === ROLE.GONE || Math.abs(px - gate) <= STREET.zone);
    keys.Space = gathered && Math.abs(x - gate) <= STREET.door && (info.step + me * 2) % 8 < 2;
    return keys;
  }
  if (snap.ph === PHASE.PICK) {
    const fresh = snap.role.map((role, i) => i).filter((i) => snap.role[i] !== ROLE.GONE && !snap.rest[i]);
    const turn = (fresh.indexOf(me) - snap.house - snap.street + fresh.length * 8) % fresh.length;
    if (!fresh.includes(me) || turn >= snap.cn) return {};
    const spot = spots(snap.house, snap.cn)[turn];
    return walkTo(spot.x, spot.y);
  }
  const trial = snap.ph === PHASE.TRIAL;
  // The first practice try starts when the performers have pressed "ready".
  if (trial && snap.hold) return { Space: snap.aux === 0 && snap.role[me] >= ROLE.CAST && !snap.ready[me] && info.step % 8 < 3 };
  if ((trial || snap.ph === PHASE.PLAY) && snap.ch !== NO_CHALLENGE) {
    const def = REGISTRY[snap.ch];
    const now = snap.ct + (info.isHost ? 0 : 4);
    const place = snap.role[me] - ROLE.CAST;
    if (place < 0) return { Space: !trial && (me + snap.house) % 2 === 0 && now % BEAT < 3 };
    const spec = specFor(def, snap.seed, snap.street, snap.house, trial ? TRIAL_LEVEL : snap.lvl, snap.cn);
    // Later seats are sloppier: they drop some inputs in the real round.
    const sloppy = !trial && me > 0 && (Math.floor(now / 12) + me * 3) % (9 - Math.min(me, 5)) === 0;
    if (def.sensors.includes("text")) {
      // Typing: press the key of the next letter, let go, and go on when the count on the wire has moved.
      const typed = snap[`p${def.player.indexOf("typed")}`][me];
      const next = spec.text[typed];
      if (!next || sloppy) return {};
      if (typing.at !== typed) { typing.at = typed; typing.since = info.step; }
      const code = next === " " ? "Space" : `Key${next.toUpperCase()}`;
      return { [code]: (info.step - typing.since) % 4 < 2 };
    }
    const due = [now - 1, now, now + 1].some((tick) => def.perfect(spec, tick, place).act);
    return { Space: due && !sloppy };
  }
  return {};
}
