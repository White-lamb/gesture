type Point = { x: number; y: number; visibility?: number };
export type HeadPose = { x: number; height: number };

export function readHead(points: readonly Point[] | undefined, aspect: number): HeadPose | null {
  const nose = points?.[0], a = points?.[11], b = points?.[12];
  if (!nose || !a || !b || ![nose, a, b].every(pt => (pt.visibility ?? 0) >= 0.55 && pt.x > 0.02 && pt.x < 0.98 && pt.y > 0.02 && pt.y < 0.98)) return null;
  const left = a.x < b.x ? a : b, right = left === a ? b : a;
  const dx = (right.x - left.x) * aspect, dy = right.y - left.y;
  const span = Math.hypot(dx, dy);
  if (span < 0.12 || dx < span * 0.65) return null;
  const x = (nose.x - (left.x + right.x) / 2) * aspect;
  const y = nose.y - (left.y + right.y) / 2;
  return { x: (x * dx + y * dy) / span ** 2, height: (x * dy - y * dx) / span ** 2 };
}

const dodgeX = 1.12;
const enterDodge = 0.075;
const releaseDodge = 0.045;

export function followHead(pose: HeadPose, neutral: HeadPose, previous = 0) {
  // Detection reads the raw camera frame; game directions use the mirrored preview.
  const movement = neutral.x - pose.x;
  if (movement >= enterDodge) return dodgeX;
  if (movement <= -enterDodge) return -dodgeX;
  if (previous > 0 && movement >= releaseDodge) return dodgeX;
  if (previous < 0 && movement <= -releaseDodge) return -dodgeX;
  return 0;
}

export function followDuck(pose: HeadPose, neutral: HeadPose, previous = 0) {
  return neutral.height - pose.height >= (previous ? 0.055 : 0.1) ? 1 : 0;
}
