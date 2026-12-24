import { useCallback, useEffect, useRef, useState } from 'react';
import { drawEmojiFace, drawPrivatePreview, readFace, type EmojiId } from './cameraCharacterFace';
import { createFacePreviewLandmarker } from './facePreviewLandmarker';


export const previewWidth = 480;
export const previewHeight = 360;
const frameInterval = 1000 / 24;
const staleFrameInterval = 200;

const messages = {
  off: '角色预览已关闭',
  loading: '正在启用角色面具…',
  tracked: '角色面具已启用',
  lost: '未识别人脸，预览已隐藏',
  error: '角色面具暂不可用，预览已隐藏',
};
type Status = keyof typeof messages;
type Palm = { x: number; y: number };

export function useCameraFacePreview(emoji: EmojiId, mirrored = true, showPalms = false, faceEmojiScale = 1) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const selected = useRef(emoji);
  const mirror = useRef(mirrored);
  const status = useRef<Status>('off');
  const dispose = useRef<(() => void) | null>(null);
  const palms = useRef<{ points: readonly Palm[]; time: number } | null>(null);
  const [message, setMessage] = useState(messages.off);

  useEffect(() => {
    selected.current = emoji;
    const context = canvas.current?.getContext('2d');
    if (context && status.current !== 'tracked') drawPrivatePreview(context, emoji);
  }, [emoji]);
  useEffect(() => () => dispose.current?.(), []);
  useEffect(() => { mirror.current = mirrored; }, [mirrored]);

  const show = useCallback((next: Status) => {
    if (status.current === next) return;
    status.current = next;
    if (next !== 'tracked') {
      const context = canvas.current?.getContext('2d');
      if (context) drawPrivatePreview(context, selected.current);
    }
    setMessage(messages[next]);
  }, []);

  const stop = useCallback(() => {
    dispose.current?.();
    dispose.current = null;
    palms.current = null;
    show('off');
  }, [show]);

  const start = useCallback((video: HTMLVideoElement, track: MediaStreamTrack) => {
    stop();
    const output = canvas.current?.getContext('2d');
    const snapshot = document.createElement('canvas');
    snapshot.width = previewWidth;
    snapshot.height = previewHeight;
    const frame = snapshot.getContext('2d');
    if (!output || !frame) {
      show('error');
      return;
    }
    show('loading');

    let cancelled = false;
    let animation = 0;
    let lastFrame = -Infinity;
    let videoTime = -1;
    let detector: Awaited<ReturnType<typeof createFacePreviewLandmarker>> | undefined;
    const conceal = () => show('lost');
    const onVisibilityChange = () => { if (document.hidden) conceal(); };
    track.addEventListener('mute', conceal);
    track.addEventListener('ended', conceal);
    video.addEventListener('waiting', conceal);
    video.addEventListener('pause', conceal);
    document.addEventListener('visibilitychange', onVisibilityChange);
    dispose.current = () => {
      cancelled = true;
      cancelAnimationFrame(animation);
      track.removeEventListener('mute', conceal);
      track.removeEventListener('ended', conceal);
      video.removeEventListener('waiting', conceal);
      video.removeEventListener('pause', conceal);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      detector?.close();
    };

    function process(now: number) {
      if (cancelled || !detector || !frame || !output) return;
      animation = requestAnimationFrame(process);
      if (document.hidden || track.muted || track.readyState !== 'live' || video.paused || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        conceal();
        return;
      }
      if (videoTime === video.currentTime) {
        if (now - lastFrame > staleFrameInterval) conceal();
        return;
      }
      if (now - lastFrame < frameInterval) return;
      lastFrame = now;
      videoTime = video.currentTime;

      try {
        // Analyze and mask the same offscreen snapshot before publishing a single pixel.
        const scale = Math.min(previewWidth / video.videoWidth, previewHeight / video.videoHeight);
        const width = video.videoWidth * scale;
        const height = video.videoHeight * scale;
        frame.fillStyle = '#102a39';
        frame.fillRect(0, 0, previewWidth, previewHeight);
        const offsetX = (previewWidth - width) / 2;
        const offsetY = (previewHeight - height) / 2;
        frame.drawImage(video, offsetX, offsetY, width, height);
        const pose = readFace(detector.detectForVideo(snapshot, now), previewWidth, previewHeight);
        if (!pose) {
          conceal();
          return;
        }
        const flipped = mirror.current;
        drawEmojiFace(frame, selected.current, { ...pose, diameter: pose.diameter * faceEmojiScale }, flipped);
        const sample = palms.current;
        if (showPalms && sample && now - sample.time <= staleFrameInterval) {
          sample.points.forEach((point, index) => {
            frame.beginPath();
            frame.arc(offsetX + point.x * width, offsetY + point.y * height, 9, 0, 2 * Math.PI);
            frame.fillStyle = index === 0 ? '#62e3ff' : '#ffcd6b';
            frame.fill();
            frame.lineWidth = 3;
            frame.strokeStyle = '#102a39';
            frame.stroke();
          });
        }
        output.setTransform(flipped ? -1 : 1, 0, 0, 1, flipped ? previewWidth : 0, 0);
        try {
          output.drawImage(snapshot, 0, 0);
        } finally {
          output.resetTransform();
        }
        show('tracked');
      } catch {
        show('error');
      }
    }

    void createFacePreviewLandmarker().then(loaded => {
      if (cancelled) {
        loaded.close();
        return;
      }
      detector = loaded;
      animation = requestAnimationFrame(process);
    }).catch(() => { if (!cancelled) show('error'); });
  }, [show, stop, showPalms, faceEmojiScale]);

  return { canvas, message, tracked: message === messages.tracked, start, stop, palms };
}
