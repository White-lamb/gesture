import { useEffect, useRef } from 'react';
import type { HandLandmarkFrame } from '../../types';

const CANVAS_WIDTH = 356;
const CANVAS_HEIGHT = 160;
const HAND_CONNECTIONS = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
] as const;

interface LandmarkPreviewCanvasProps {
  handLandmarks: HandLandmarkFrame[];
}

export function LandmarkPreviewCanvas({ handLandmarks }: LandmarkPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');

    if (!canvas || !context) {
      return;
    }

    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = CANVAS_WIDTH * pixelRatio;
    canvas.height = CANVAS_HEIGHT * pixelRatio;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    drawLandmarkPreview(context, handLandmarks);
  }, [handLandmarks]);

  return (
    <div className="gesture-training-panel__landmark-preview" aria-label="手部点位预览">
      <div className="gesture-training-panel__landmark-preview-header">
        <span>点位预览</span>
        <b>{handLandmarks.length > 0 ? `${handLandmarks.length} 只手` : '未读到手'}</b>
      </div>
      <canvas
        aria-hidden="true"
        height={CANVAS_HEIGHT}
        ref={canvasRef}
        width={CANVAS_WIDTH}
      />
    </div>
  );
}

function drawLandmarkPreview(context: CanvasRenderingContext2D, handLandmarks: HandLandmarkFrame[]) {
  context.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  drawBackground(context);

  if (handLandmarks.length === 0) {
    drawEmptyState(context);
    return;
  }

  handLandmarks.forEach((hand, index) => {
    drawHand(context, hand, index);
  });
}

function drawBackground(context: CanvasRenderingContext2D) {
  context.fillStyle = 'rgba(246, 244, 236, 0.045)';
  context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  context.strokeStyle = 'rgba(246, 244, 236, 0.08)';
  context.lineWidth = 1;

  for (let x = 0; x <= CANVAS_WIDTH; x += 44.5) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, CANVAS_HEIGHT);
    context.stroke();
  }

  for (let y = 0; y <= CANVAS_HEIGHT; y += 40) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(CANVAS_WIDTH, y);
    context.stroke();
  }
}

function drawEmptyState(context: CanvasRenderingContext2D) {
  context.fillStyle = 'rgba(246, 244, 236, 0.48)';
  context.font = '800 12px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('等待手部点位', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
}

function drawHand(context: CanvasRenderingContext2D, hand: HandLandmarkFrame, index: number) {
  const color = index === 0 ? '#58d782' : '#58a6ff';
  const shadowColor = index === 0 ? 'rgba(88, 215, 130, 0.34)' : 'rgba(88, 166, 255, 0.34)';

  context.strokeStyle = color;
  context.lineWidth = 2;
  context.shadowColor = shadowColor;
  context.shadowBlur = 8;
  context.lineCap = 'round';
  context.lineJoin = 'round';

  for (const [startIndex, endIndex] of HAND_CONNECTIONS) {
    const start = hand.landmarks[startIndex];
    const end = hand.landmarks[endIndex];

    if (!start || !end) {
      continue;
    }

    context.beginPath();
    context.moveTo(start.x * CANVAS_WIDTH, start.y * CANVAS_HEIGHT);
    context.lineTo(end.x * CANVAS_WIDTH, end.y * CANVAS_HEIGHT);
    context.stroke();
  }

  context.shadowBlur = 0;
  context.fillStyle = color;

  hand.landmarks.forEach((landmark, landmarkIndex) => {
    const radius = landmarkIndex === 0 ? 4 : 3;
    context.beginPath();
    context.arc(landmark.x * CANVAS_WIDTH, landmark.y * CANVAS_HEIGHT, radius, 0, Math.PI * 2);
    context.fill();
  });
}
