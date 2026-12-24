import { useCallback, useEffect, useRef, useState } from 'react';
import { cameraErrorMessage, openCamera, releaseCamera, TrackingModelError } from '../../services/camera';
import { createFaceLandmarker } from '../../services/faceLandmarkerService';
import { createPoseLandmarker } from '../../services/poseLandmarkerService';
import { drawEmoji } from '../../services/emojiFacePreview';
import { readHead, type HeadPose } from './headPose';

type Status = 'off' | 'loading' | 'searching' | 'tracked' | 'error';

export function useHeadCamera() {
  const emoji = useRef('🙂');
  const preview = useRef<HTMLCanvasElement>(null);
  const clear = () => { const canvas = preview.current; canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height); };
  const pose = useRef<HeadPose | null>(null);
  const stopCurrent = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<Status>('off');
  const [message, setMessage] = useState('');
  const stop = useCallback(() => {
    stopCurrent.current?.();
    stopCurrent.current = null;
    pose.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  async function start() {
    if (stopCurrent.current) return;
    setStatus('loading');
    setMessage('');
    const video = document.createElement('video');
    video.muted = video.playsInline = true;
    let cancelled = false;
    let stream: MediaStream | undefined;
    let detector: Awaited<ReturnType<typeof createFaceLandmarker>> | undefined;
    let body: Awaited<ReturnType<typeof createPoseLandmarker>> | undefined;
    const snapshot = document.createElement('canvas');
    const ctx = snapshot.getContext('2d')!;
    let animation = 0;
    let frameTime = -1;
    let lastFrame = -Infinity;
    let lastStatus: Status = 'loading';
    function publish(next: HeadPose | null) {
      pose.current = next;
      const state = next ? 'tracked' : 'searching';
      if (state !== lastStatus) setStatus(lastStatus = state);
    }
    function fail(text: string) {
      stop();
      setMessage(text);
      setStatus('error');
    }
    const ended = () => fail('摄像头已断开，请重新开启。');
    const onVisibility = () => { if (document.hidden) { clear(); publish(null); } };
    stopCurrent.current = () => {
      cancelled = true;
      cancelAnimationFrame(animation);
      document.removeEventListener('visibilitychange', onVisibility);
      for (const track of stream?.getTracks() ?? []) {
        track.removeEventListener('ended', ended);
      }
      releaseCamera(stream);
      video.pause();
      video.srcObject = null;
      detector?.close();
      body?.close();
      clear();
    };

    try {
      stream = await openCamera({
        facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 },
      });
      if (cancelled) { releaseCamera(stream); return; }
      const track = stream.getVideoTracks()[0];
      track.addEventListener('ended', ended);
      video.srcObject = stream;
      await video.play();
      if (cancelled) return;
      const loaded = await createFaceLandmarker().catch(cause => { throw new TrackingModelError('人脸', cause); });
      if (cancelled) { loaded.close(); return; }
      detector = loaded;
      const loadedBody = await createPoseLandmarker().catch(cause => { throw new TrackingModelError('姿态', cause); });
      if (cancelled) { loadedBody.close(); return; }
      body = loadedBody;
      document.addEventListener('visibilitychange', onVisibility);
      publish(null);
      function tick(now: number) {
        if (cancelled) return;
        animation = requestAnimationFrame(tick);
        if (document.hidden || track.muted || track.readyState !== 'live' || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
          clear();
          publish(null);
          return;
        }
        if (video.currentTime === frameTime) {
          if (now - lastFrame > 240) { clear(); publish(null); }
          return;
        }
        if (now - lastFrame < 1000 / 18) return;
        frameTime = video.currentTime;
        lastFrame = now;
        try {
          const aspect = video.videoWidth / video.videoHeight;
          const width = Math.min(480, video.videoWidth), height = Math.round(width / aspect);
          if (snapshot.width !== width || snapshot.height !== height) {
            snapshot.width = width;
            snapshot.height = height;
          }
          ctx.drawImage(video, 0, 0, width, height);
          const face = loaded.detectForVideo(snapshot, now);
          const upper = loadedBody.detectForVideo(snapshot, now);
          const gesture = readHead(upper.landmarks[0], aspect);
          // CSS mirrors the composed preview; counter-mirror only the glyph.
          if (!drawEmoji(ctx, face, true, emoji.current, .8)) {
            clear();
            publish(null);
            return;
          }
          const canvas = preview.current;
          if (canvas) {
            if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
            canvas.getContext('2d')!.drawImage(snapshot, 0, 0);
          }
          publish(gesture);
        } catch {
          fail('动作追踪中断，请重新开启摄像头。');
        }
      }
      animation = requestAnimationFrame(tick);
    } catch (error) {
      if (cancelled) return;
      fail(cameraErrorMessage(error, '无法启用摄像头或动作追踪，请检查设备后重试。'));
    }
  }
  return { pose, preview, emoji, status, message, start, stop: () => { stop(); setStatus('off'); setMessage(''); } };
}
