import { FaceLandmarker, type FaceLandmarkerResult } from '@mediapipe/tasks-vision';

const oval = [...new Set(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map(edge => edge.start))];

export function drawEmoji(ctx: CanvasRenderingContext2D, result: FaceLandmarkerResult, mirrored = false, selectedGlyph?: string, size = 1) {
  const points = result.faceLandmarks[0];
  if (result.faceLandmarks.length !== 1 || !points?.[33] || !points[263]) return false;
  const { width, height } = ctx.canvas;
  const dx = (points[263].x - points[33].x) * width;
  const dy = (points[263].y - points[33].y) * height;
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || dx < 5) return false;
  const roll = Math.atan2(dy, dx), c = Math.cos(roll), s = Math.sin(roll);
  const outline = oval.map(index => {
    const pt = points[index];
    return pt && { x: pt.x * width * c + pt.y * height * s, y: -pt.x * width * s + pt.y * height * c };
  });
  if (!outline.every(pt => pt && Number.isFinite(pt.x) && Number.isFinite(pt.y))) return false;
  const xs = outline.map(pt => pt.x), ys = outline.map(pt => pt.y);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  if (w < 12 || h < 12) return false;
  const x = Math.min(...xs) + w / 2, y = Math.min(...ys) + h / 2;
  const radius = Math.max(...outline.map(pt => Math.hypot(pt.x - x, pt.y - y))) * 1.14;
  const glyph = selectedGlyph ?? '🙂';
  ctx.save();
  ctx.font = '160px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText(glyph);
  const glyphWidth = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
  const glyphHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
  if (!(glyphWidth > 0 && glyphHeight > 0)) { ctx.restore(); return false; }
  ctx.rotate(roll);
  ctx.translate(x, y);
  if (!selectedGlyph) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    ctx.fillStyle = '#ffcf58';
    ctx.fill();
  }
  // Give unbacked, round face glyphs room for transparent edges.
  const diameter = radius * (selectedGlyph ? 2.5 : 2) * size;
  const scale = diameter / Math.min(glyphWidth, glyphHeight);
  ctx.scale(mirrored ? -scale : scale, scale);
  ctx.fillText(glyph, (metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) / 2,
    (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2);
  ctx.restore();
  return true;
}