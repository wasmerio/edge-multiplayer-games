// Each seat has a distinct correction error; no hidden simulation state is read.
export default function bot(snap, info) {
  const g = info.game, i = info.seat;
  if (i < 0 || !snap.active[i] || snap.phase !== g.PHASE.AIM || snap.shots[i] >= 2 || snap.age[i] < g.FLIGHT_TICKS) return {};
  const origin = g.tee();
  const error = [0, 10, -19, 27, -34, 16, -25, 38][i];
  const dx = snap.tx - origin.x - snap.wind + error;
  const dy = origin.y - snap.ty;
  const angle = Math.atan2(dx, dy) * 180 / Math.PI;
  const charge = Math.max(1, Math.min(g.MAX_CHARGE, (Math.hypot(dx, dy) - 80) / 6));
  const difference = angle - snap.angle[i];
  const aligned = Math.abs(difference) < 5;
  return {
    ArrowLeft: difference < -1.8,
    ArrowRight: difference > 1.8,
    Space: (snap.holding[i] || aligned) && snap.charge[i] < charge - (info.isHost ? 0 : 2),
  };
}
