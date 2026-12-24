import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildFaceOverlayRegions,
  detectVideoFaces,
  loadFaceDetector,
  type FaceDetector,
} from '../services/faceDetectorService';
import {
  detectVideoHands,
  loadHandLandmarker,
  type HandLandmarker,
} from '../../../services/handLandmarkerService';
import { FACE_OVERLAY_ENABLED } from '../constants';
import { cameraErrorMessage, openCamera, releaseCamera } from '../../../services/camera';
import type { CameraInputStatus, FaceOverlayRegion, FingerInput, HandLandmarkFrame, TrackedHandLandmarkFrame } from '../types';
import { updateFingerTracks, type FingerTrack } from '../utils/finger-tracks';

const FACE_DETECTION_INTERVAL_MS = 120;

export function useHandCameraInput() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const faceDetectorRef = useRef<FaceDetector | null>(null);
  const frameRef = useRef(0);
  const lastFaceDetectionAtRef = useRef(0);
  const tracksRef = useRef<Map<string, FingerTrack>>(new Map());
  const mirroredRef = useRef(true);

  const [status, setStatus] = useState<CameraInputStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [fingers, setFingers] = useState<FingerInput[]>([]);
  const [handLandmarks, setHandLandmarks] = useState<TrackedHandLandmarkFrame[]>([]);
  const [faceOverlayRegions, setFaceOverlayRegions] = useState<FaceOverlayRegion[]>([]);
  const [handsCount, setHandsCount] = useState(0);
  const [mirrored, setMirroredState] = useState(true);

  const stopDetection = useCallback(() => {
    if (frameRef.current) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    }
  }, []);

  const stopStream = useCallback(() => {
    generation.current++;
    releaseCamera(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stop = useCallback(() => {
    stopDetection();
    stopStream();
    faceDetectorRef.current = null;
    tracksRef.current.clear();
    setFingers([]);
    setHandLandmarks([]);
    setFaceOverlayRegions([]);
    setHandsCount(0);
    setStatus('idle');
  }, [stopDetection, stopStream]);

  const runDetectionLoop = useCallback(() => {
    const detect = () => {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      const faceDetector = faceDetectorRef.current;

      if (!video || !landmarker || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        frameRef.current = window.requestAnimationFrame(detect);
        return;
      }

      const now = performance.now();
      const result = detectVideoHands(landmarker, video, now);
      const nextFaceOverlayRegions =
        FACE_OVERLAY_ENABLED && faceDetector && now - lastFaceDetectionAtRef.current >= FACE_DETECTION_INTERVAL_MS
          ? detectFaceOverlayRegions(faceDetector, video, now, mirroredRef.current)
          : null;
      setHandsCount(result.landmarks.length);
      setHandLandmarks(
        result.landmarks.map((landmarks, index) => ({
          handedness: normalizeHandedness(result.handedness[index]?.[0]?.categoryName),
          worldLandmarks: result.worldLandmarks?.[index],
          landmarks: landmarks.map((landmark) => ({
            x: mirroredRef.current ? 1 - landmark.x : landmark.x,
            y: landmark.y,
            z: landmark.z ?? 0,
          })),
        })),
      );
      setFingers(updateFingerTracks(result, tracksRef.current, now, mirroredRef.current));
      if (nextFaceOverlayRegions) {
        lastFaceDetectionAtRef.current = now;
        setFaceOverlayRegions(nextFaceOverlayRegions);
      }
      frameRef.current = window.requestAnimationFrame(detect);
    };

    stopDetection();
    frameRef.current = window.requestAnimationFrame(detect);
  }, [stopDetection]);

  const start = useCallback(async () => {
    if (status === 'starting' || status === 'running') {
      return;
    }

    setStatus('starting');
    setErrorMessage('');

    stopStream();
    const id = generation.current;
    try {
      const stream = await openCamera({
        facingMode: 'user',
        frameRate: { ideal: 30, max: 60 },
        height: { ideal: 720 },
        width: { ideal: 1280 },
      });
      if (id !== generation.current) { releaseCamera(stream); return; }
      streamRef.current = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (id === generation.current) stop();
      }, { once: true });

      const video = videoRef.current;
      if (!video) {
        throw new Error('摄像头画面容器尚未准备好。');
      }

      video.srcObject = stream;
      await video.play();
      if (id !== generation.current) return;

      const landmarker = await loadHandLandmarker();
      if (id !== generation.current) return;
      landmarkerRef.current = landmarker;
      setStatus('running');
      runDetectionLoop();
      if (FACE_OVERLAY_ENABLED) {
        void loadOptionalFaceDetector().then((faceDetector) => {
          if (id === generation.current) faceDetectorRef.current = faceDetector;
        });
      }
    } catch (error) {
      if (id !== generation.current) return;
      stopDetection();
      stopStream();
      setHandsCount(0);
      setHandLandmarks([]);
      setFaceOverlayRegions([]);
      setStatus('error');
      setErrorMessage(cameraErrorMessage(error, '摄像头或手势识别启动失败，请重试。'));
    }
  }, [runDetectionLoop, status, stop, stopDetection, stopStream]);

  const setMirrored = useCallback((nextMirrored: boolean) => {
    mirroredRef.current = nextMirrored;
    setMirroredState(nextMirrored);
    lastFaceDetectionAtRef.current = 0;
    tracksRef.current.clear();
    setFingers([]);
    setHandLandmarks([]);
    setFaceOverlayRegions([]);
    setHandsCount(0);
  }, []);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

  useEffect(() => stop, [stop]);

  return {
    errorMessage,
    faceOverlayRegions,
    fingers,
    handLandmarks,
    handsCount,
    mirrored,
    setMirrored,
    start,
    status,
    stop,
    videoRef,
  };
}

async function loadOptionalFaceDetector() {
  try {
    return await loadFaceDetector();
  } catch {
    return null;
  }
}

function detectFaceOverlayRegions(
  faceDetector: FaceDetector,
  video: HTMLVideoElement,
  timestampMs: number,
  mirrored: boolean,
) {
  try {
    return buildFaceOverlayRegions(detectVideoFaces(faceDetector, video, timestampMs), video, mirrored);
  } catch {
    return [];
  }
}

function normalizeHandedness(handedness: string | undefined): HandLandmarkFrame['handedness'] {
  if (handedness === 'Left') return 'left';
  if (handedness === 'Right') return 'right';
  return 'unknown';
}
