import { FaceLandmarker, type FaceLandmarkerResult } from '@mediapipe/tasks-vision';

const faceOval = [...new Set(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map(edge => edge.start))];

export function readFace(result: FaceLandmarkerResult, width: number, height: number) {
  if (result.faceLandmarks.length !== 1) return null;
  const points = result.faceLandmarks[0];
  const eyeA = points[33];
  const eyeB = points[263];
  if (!eyeA || !eyeB) return null;
  const dx = (eyeB.x - eyeA.x) * width;
  const dy = (eyeB.y - eyeA.y) * height;
  if (Math.hypot(dx, dy) < 8) return null;
  const roll = Math.atan2(dy, dx);
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  const outline = faceOval.map(index => {
    const point = points[index];
    return point && { x: point.x * width * cos + point.y * height * sin, y: point.y * height * cos - point.x * width * sin };
  });
  if (!outline.every(point => point && Number.isFinite(point.x) && Number.isFinite(point.y))) return null;
  const left = Math.min(...outline.map(point => point.x));
  const right = Math.max(...outline.map(point => point.x));
  const top = Math.min(...outline.map(point => point.y));
  const bottom = Math.max(...outline.map(point => point.y));
  const faceWidth = right - left;
  const faceHeight = bottom - top;
  if (faceWidth < 16 || faceHeight < 16) return null;
  const centerX = (left + right) / 2;
  const centerY = (top + bottom) / 2;
  const diameter = 2.24 * Math.max(...outline.map(point =>
    Math.hypot(point.x - centerX, point.y - centerY)));
  return {
    x: centerX * cos - centerY * sin,
    y: centerY * cos + centerX * sin,
    roll,
    diameter,
  };
}

type EmojiPose = NonNullable<ReturnType<typeof readFace>>;

export const emojiChoices = [
  { id: 'smile', glyph: '😀', label: '笑脸' },
  { id: 'heart', glyph: '😍', label: '爱心眼' },
  { id: 'cool', glyph: '😎', label: '墨镜' },
  { id: 'surprise', glyph: '😮', label: '惊讶' },
  { id: 'panda', glyph: '🐼', label: '熊猫' },
  { id: 'cat', glyph: '😺', label: '猫咪' },
  { id: 'laugh', glyph: '😂', label: '笑哭' },
  { id: 'wink', glyph: '😉', label: '眨眼' },
  { id: 'playful', glyph: '😜', label: '吐舌' },
  { id: 'stars', glyph: '🤩', label: '星星眼' },
  { id: 'sleepy', glyph: '😴', label: '睡觉' },
  { id: 'sad', glyph: '😢', label: '流泪' },
  { id: 'angry', glyph: '😡', label: '生气' },
  { id: 'scream', glyph: '😱', label: '尖叫' },
  { id: 'thinking', glyph: '🤔', label: '思考' },
  { id: 'clown', glyph: '🤡', label: '小丑' },
  { id: 'robot', glyph: '🤖', label: '机器人' },
  { id: 'dog', glyph: '🐶', label: '小狗' },
  { id: 'fox', glyph: '🦊', label: '狐狸' },
  { id: 'bear', glyph: '🐻', label: '小熊' },
] as const;

export type EmojiId = typeof emojiChoices[number]['id'];

export function drawEmojiFace(ctx: CanvasRenderingContext2D, id: EmojiId, pose: EmojiPose, mirrored = false) {
  const emoji = emojiChoices.find(choice => choice.id === id) ?? emojiChoices[0];
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.roll);
  ctx.font = '192px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const bounds = ctx.measureText(emoji.glyph);
  const width = bounds.actualBoundingBoxLeft + bounds.actualBoundingBoxRight;
  const height = bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent;
  const scale = pose.diameter / Math.max(1, Math.min(width, height));
  ctx.scale(mirrored ? -scale : scale, scale);
  ctx.fillText(emoji.glyph,
    (bounds.actualBoundingBoxLeft - bounds.actualBoundingBoxRight) / 2,
    (bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2);
  ctx.restore();
}

export function drawPrivatePreview(ctx: CanvasRenderingContext2D, id: EmojiId) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#16374b';
  ctx.fillRect(0, 0, width, height);
  drawEmojiFace(ctx, id, {
    x: width / 2,
    y: height / 2,
    diameter: height * .48,
    roll: 0,
  });
}
