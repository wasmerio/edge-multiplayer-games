export default function bot(snap, info) {
  const me = info.seat, game = info.game;
  if (me < 0 || snap.over || snap.ready || !snap.active[me] || snap.root[me]) return {};
  const board = game.unpack(snap.tiles), cell = snap.cell[me];
  const x = cell % 7, y = Math.floor(cell / 7);
  const distance = c => Math.abs(c % 7 - x) + Math.abs(Math.floor(c / 7) - y);
  const gain = c => game.cross(c).reduce((sum, at) => sum + (board[at] === me ? 0 : board[at] < 0 ? 1 : 1.3), 0);
  const canBloom = snap.cd[me] === 0;
  let target = cell, best = -Infinity;
  for (let c = 0; c < 49; c++) {
    const dist = distance(c);
    let value = canBloom ? gain(c) - dist * (0.9 + me * 0.07) : (board[c] === me ? -3 : 3) - dist * 0.7;
    if (c === cell && !canBloom) value -= 5;
    // Nearby growing rivals are worth a detour; vary each gardener's aggression.
    for (let j = 0; j < snap.cell.length; j++) if (j !== me && snap.active[j] && snap.root[j] && snap.cell[j] === c && dist <= 2) value += 3 + me % 3;
    value += ((c * 13 + me * 23 + info.round * 7) % 17) * 0.035;
    if (value > best) { best = value; target = c; }
  }
  const plant = canBloom && gain(cell) >= 3 && (target === cell || gain(cell) >= 6 + me % 2);
  if (plant) return { Space: info.step % 6 < 2 };
  const dx = target % 7 - x, dy = Math.floor(target / 7) - y;
  const horizontal = dx !== 0 && (dy === 0 || (me + snap.harvest) % 2 === 0);
  return { ArrowLeft: horizontal && dx < 0, ArrowRight: horizontal && dx > 0, ArrowUp: !horizontal && dy < 0, ArrowDown: !horizontal && dy > 0 };
}
