// Reads a line's mouth track (made by tools/lips.py) at any moment: 30 values a second, eased in between.

export function mouthAt(track, t) {
  const f = t * track.fps; const i = Math.floor(f); const k = f - i; const last = track.open.length - 1;
  if (t < 0 || i >= last) return { mouth: [0, 0, 0], loud: 0, stress: 0 };
  const at = (list) => (list[i] + (list[Math.min(last, i + 1)] - list[i]) * k) / 99;
  return { mouth: [at(track.open), at(track.wide), at(track.teeth)], loud: Math.min(1, at(track.loud)), stress: at(track.stress) };
}
