import { useEffect, useRef, useState } from 'react';
import { cameraErrorMessage, openCamera, releaseCamera } from '../../services/camera';
import { detectVideoHands, loadHandLandmarker } from '../../services/handLandmarkerService';
import { createFaceLandmarker } from '../../services/faceLandmarkerService';
import { drawEmoji } from '../../services/emojiFacePreview';
import { rightHandOk, rightHandPose, rightPalm } from './rules';

export function usePalmCamera() {
  const video = useRef<HTMLVideoElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const emoji = useRef('🙂');
  const cleanup = useRef<(() => void) | null>(null);
  const latest = useRef<{ palm: NonNullable<ReturnType<typeof rightPalm>>; time: number; ok: boolean; pose: ReturnType<typeof rightHandPose> } | null>(null);
  const [status, setStatus] = useState<'off' | 'loading' | 'on' | 'error'>('off');
  const [error, setError] = useState('');
  const [palm, setPalm] = useState<ReturnType<typeof rightPalm>>(null);


  useEffect(() => () => cleanup.current?.(), []);

  function stop(message?: string) {
    cleanup.current?.();
    setPalm(null);
    setError(message ?? '');
    setStatus(message ? 'error' : 'off');
  }

  async function start() {
    const element = video.current;
    if (!element || cleanup.current) return;
    let active = true;
    let stream: MediaStream | undefined;
    let track: MediaStreamTrack | undefined;
    let frame = 0;
    let face: Awaited<ReturnType<typeof createFaceLandmarker>> | undefined;
    const output = preview.current?.getContext('2d');
    const snapshot = document.createElement('canvas');
    snapshot.width = output?.canvas.width ?? 320;
    snapshot.height = output?.canvas.height ?? 240;
    const image = snapshot.getContext('2d');
    const clearPreview = () => output?.clearRect(0, 0, snapshot.width, snapshot.height);
    const visibilityChanged = () => { if (document.hidden) clearPreview(); };
    let lastPreview = -Infinity;
    const ended = () => stop('摄像头已断开，请重新开启。');
    cleanup.current = () => {
      active = false;
      cancelAnimationFrame(frame);
      track?.removeEventListener('ended', ended);
      track?.removeEventListener('mute', clearPreview);
      document.removeEventListener('visibilitychange', visibilityChanged);
      releaseCamera(stream);
      clearPreview();
      face?.close();
      element.srcObject = null;
      latest.current = null;
      cleanup.current = null;
    };
    setError('');
    setStatus('loading');
    try {
      stream = await openCamera({ facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } });
      if (!active) { releaseCamera(stream); return; }
      track = stream.getVideoTracks()[0];
      if (!track || track.readyState !== 'live') { ended(); return; }
      track.addEventListener('ended', ended);
      track.addEventListener('mute', clearPreview);
      document.addEventListener('visibilitychange', visibilityChanged);
      element.srcObject = stream;
      await element.play();
      if (!active) return;
      const model = await loadHandLandmarker();
      if (!active) return;
      setStatus('on');
      if (output && image) {
        void createFaceLandmarker().then(loaded => {
          if (active) face = loaded;
          else loaded.close();
        }).catch(() => { if (active) clearPreview(); });
      }
      let lastVideoTime = -1;
      let lastDetection = 0;
      const detect = (now: number) => {
        if (!active) return;
        const canRead = !document.hidden && !track?.muted && !element.paused && element.readyState >= 2;
        if (!canRead || now - lastPreview > 240) clearPreview();
        if (canRead && element.currentTime !== lastVideoTime && now - lastDetection >= 32) {
          lastVideoTime = element.currentTime;
          lastDetection = now;
          try {
            const result = detectVideoHands(model, element, now);
            const next = rightPalm(result);
            latest.current = next ? { palm: next, time: now, ok: rightHandOk(result), pose: rightHandPose(result, element.videoWidth / (element.videoHeight || 1)) } : null;
            const scale = Math.min(snapshot.width / element.videoWidth, snapshot.height / element.videoHeight);
            const w = element.videoWidth * scale;
            const h = element.videoHeight * scale;
            setPalm(next && w && h ? {
              x: .5 + (next.x - .5) * w / snapshot.width,
              y: .5 + (next.y - .5) * h / snapshot.height,
            } : null);
            if (face && image && output && w && h && now - lastPreview >= 1000 / 18) {
              lastPreview = now;
              try {
                // Detect and mask the same offscreen frame before displaying it.
                image.fillStyle = '#21463e';
                image.fillRect(0, 0, snapshot.width, snapshot.height);
                image.drawImage(element, (snapshot.width - w) / 2, (snapshot.height - h) / 2, w, h);
                if (drawEmoji(image, face.detectForVideo(snapshot, now), true, emoji.current)) {
                  output.setTransform(-1, 0, 0, 1, snapshot.width, 0);
                  try { output.drawImage(snapshot, 0, 0); } finally { output.resetTransform(); }
                } else clearPreview();
              } catch { clearPreview(); }
            }
          } catch {
            stop('手势识别中断，请重新开启摄像头。');
            return;
          }
        } else if (latest.current && now - latest.current.time > 240) {
          latest.current = null;
          setPalm(null);
        }
        frame = requestAnimationFrame(detect);
      };
      frame = requestAnimationFrame(detect);
    } catch (cause) {
      if (!active) return;
      stop(cameraErrorMessage(cause, '摄像头或手势模型启动失败，请重试。'));
    }
  }

  return { video, preview, emoji, status, error, palm, latest, start, stop };
}
