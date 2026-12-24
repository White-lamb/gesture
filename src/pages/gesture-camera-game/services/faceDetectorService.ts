import {
  FaceDetector,
  FilesetResolver,
  type Detection,
  type FaceDetectorResult,
} from '@mediapipe/tasks-vision';
import { FACE_DETECTOR_MODEL_PATH } from '../constants';
import type { FaceOverlayRegion } from '../types';
import { publicAsset } from '../../../app/publicAssets';

const FACE_DETECTOR_WASM_URL = publicAsset('mediapipe/wasm');

let faceDetectorPromise: Promise<FaceDetector> | null = null;

export async function loadFaceDetector(modelAssetPath = FACE_DETECTOR_MODEL_PATH) {
  if (!faceDetectorPromise) {
    faceDetectorPromise = createFaceDetector(modelAssetPath).catch((error: unknown) => {
      faceDetectorPromise = null;
      throw error;
    });
  }

  return faceDetectorPromise;
}

export function detectVideoFaces(
  faceDetector: FaceDetector,
  video: HTMLVideoElement,
  timestampMs: number,
): FaceDetectorResult {
  return faceDetector.detectForVideo(video, timestampMs);
}

export function buildFaceOverlayRegions(
  result: FaceDetectorResult,
  video: HTMLVideoElement,
  mirrored: boolean,
): FaceOverlayRegion[] {
  return result.detections.flatMap((detection) => {
    const region = buildNoseToChinRegion(detection, video, mirrored);

    return region ? [region] : [];
  });
}

export type { FaceDetector, FaceDetectorResult };

async function createFaceDetector(modelAssetPath: string) {
  const vision = await FilesetResolver.forVisionTasks(FACE_DETECTOR_WASM_URL);

  return FaceDetector.createFromOptions(vision, {
    baseOptions: {
      delegate: 'GPU',
      modelAssetPath,
    },
    minDetectionConfidence: 0.55,
    runningMode: 'VIDEO',
  });
}

function buildNoseToChinRegion(
  detection: Detection,
  video: HTMLVideoElement,
  mirrored: boolean,
): FaceOverlayRegion | null {
  const box = detection.boundingBox;

  if (!box || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return null;
  }

  const faceBounds = {
    height: box.height / video.videoHeight,
    width: box.width / video.videoWidth,
    x: box.originX / video.videoWidth,
    y: box.originY / video.videoHeight,
  };
  const nose = findKeypoint(detection, 'nose');
  const mouth = findKeypoint(detection, 'mouth');
  const top = nose?.y ?? faceBounds.y + faceBounds.height * 0.45;
  const bottom = faceBounds.y + faceBounds.height * 0.96;
  const centerX = nose?.x ?? mouth?.x ?? faceBounds.x + faceBounds.width / 2;
  const width = Math.max(faceBounds.width * 0.28, 0.08);
  const region = {
    confidence: detection.categories[0]?.score ?? 0,
    height: Math.max(0.04, bottom - top),
    kind: 'nose-to-chin' as const,
    width,
    x: centerX - width / 2,
    y: top,
  };

  return clampRegion(mirrored ? mirrorRegion(region) : region);
}

function findKeypoint(detection: Detection, labelPart: string) {
  return detection.keypoints.find((keypoint) => keypoint.label?.toLowerCase().includes(labelPart));
}

function mirrorRegion(region: FaceOverlayRegion): FaceOverlayRegion {
  return {
    ...region,
    x: 1 - region.x - region.width,
  };
}

function clampRegion(region: FaceOverlayRegion): FaceOverlayRegion {
  const x = clamp(region.x, 0, 1);
  const y = clamp(region.y, 0, 1);

  return {
    ...region,
    height: clamp(region.height, 0, 1 - y),
    width: clamp(region.width, 0, 1 - x),
    x,
    y,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
