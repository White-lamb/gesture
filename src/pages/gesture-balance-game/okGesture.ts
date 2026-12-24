type HandPoint = { x: number; y: number; z: number };

export function isOkGesture(points: readonly HandPoint[]) {
  if (points.length !== 21) return false;
  const distance = (a: number, b: number) => {
    const from = points[a], to = points[b];
    return Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z);
  };
  const palm = distance(0, 9);
  if (!(palm > .015) || distance(4, 8) > palm * .23) return false;

  function extension(base: number) {
    const length = distance(base, base + 1) + distance(base + 1, base + 2) + distance(base + 2, base + 3);
    return length > palm * .2 ? distance(base, base + 3) / length : 0;
  }

  return extension(5) < .82 && [9, 13, 17].every(base =>
    extension(base) > .8 && distance(0, base + 3) > distance(0, base + 1) + palm * .16,
  );
}
