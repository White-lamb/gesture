import { useLayoutEffect, useRef, type RefObject } from 'react';
import { HandLandmarker } from '@mediapipe/tasks-vision';
import { previewHeight, previewWidth } from '../../../../services/useCameraFacePreview';
import type { TrackedHandLandmarkFrame } from '../../types';

export function HandLandmarkOverlay({ hands, videoRef }: {
  hands: TrackedHandLandmarkFrame[];
  videoRef: RefObject<HTMLVideoElement>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, previewWidth, previewHeight);

    const video = videoRef.current;
    if (!video?.videoWidth || !video.videoHeight) return;
    const scale = Math.min(previewWidth / video.videoWidth, previewHeight / video.videoHeight);
    const width = video.videoWidth * scale;
    const height = video.videoHeight * scale;
    const left = (previewWidth - width) / 2;
    const top = (previewHeight - height) / 2;

    context.save();
    context.beginPath();
    context.rect(left, top, width, height);
    context.clip();
    context.lineWidth = 2;
    hands.forEach(({ landmarks }, index) => {
      const color = index === 0 ? '#58d782' : '#58a6ff';
      const points = landmarks.map(({ x, y }) => ({ x: left + x * width, y: top + y * height }));
      context.strokeStyle = color;
      context.beginPath();
      for (const { start, end } of HandLandmarker.HAND_CONNECTIONS) {
        if (!points[start] || !points[end]) continue;
        context.moveTo(points[start].x, points[start].y);
        context.lineTo(points[end].x, points[end].y);
      }
      context.stroke();

      context.fillStyle = color;
      context.strokeStyle = '#fffaf0';
      points.forEach(({ x, y }, joint) => {
        context.beginPath();
        context.arc(x, y, joint % 4 === 0 ? 5 : 4, 0, Math.PI * 2);
        context.fill();
        context.stroke();
      });
    });
    context.restore();
  }, [hands, videoRef]);

  return <canvas ref={canvasRef} className="game-stage__masked-preview" width={previewWidth} height={previewHeight} aria-hidden="true" />;
}
