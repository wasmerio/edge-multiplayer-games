// One self-contained module. Plan from public tile shapes, never from a hidden solution.
export default function bot(snap, info) {
  const me = info.seat, g = info.game;
  if (me < 0 || !snap.active[me] || snap.phase !== g.PHASE.WORK || snap.done[me]) return {};
  const plan = g.planRoute(snap.types, snap.inlet, snap.outlet, snap.rot[me]);
  if (!plan) return {};
  const cursor = snap.cursor[me];
  const missing = plan.path.filter((c) => g.ports(snap.types, snap.rot[me], c) !== g.ports(snap.types, plan.rot, c));
  missing.sort((a, b) => {
    const dist = (c) => Math.abs(c % 3 - cursor % 3) + Math.abs(Math.floor(c / 3) - Math.floor(cursor / 3));
    return dist(a) - dist(b);
  });
  if (!missing.length) return {};
  const target = missing[0], dx = target % 3 - cursor % 3, dy = Math.floor(target / 3) - Math.floor(cursor / 3);
  // Different thinking breaks prevent identical first-finish times; release every rotation.
  const think = (info.step + me * 5) % (24 + me * 3) < me * 2;
  const press = info.step % (5 + me % 3) < 2;
  return {
    ArrowLeft: !think && dx < 0, ArrowRight: !think && dx > 0,
    ArrowUp: !think && dx === 0 && dy < 0, ArrowDown: !think && dx === 0 && dy > 0,
    Space: !think && target === cursor && press,
  };
}
