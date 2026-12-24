import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import { publicAsset } from '../app/publicAssets';
import { TrackingModelError } from './camera';

const HAND_LANDMARKER_WASM_URL = publicAsset('mediapipe/wasm');
const HAND_LANDMARKER_MODEL_URL = publicAsset('mediapipe/models/hand_landmarker.task');

let handLandmarkerPromise: Promise<HandLandmarker> | null = null;

export async function loadHandLandmarker() {
  if (!handLandmarkerPromise) {
    handLandmarkerPromise = createHandLandmarker().catch(cause => {
      handLandmarkerPromise = null;
      throw new TrackingModelError('手势', cause);
    });
  }

  return handLandmarkerPromise;
}

export function detectVideoHands(
  handLandmarker: HandLandmarker,
  video: HTMLVideoElement,
  timestampMs: number,
): HandLandmarkerResult {
  return handLandmarker.detectForVideo(video, timestampMs);
}

export type { HandLandmarker, HandLandmarkerResult, NormalizedLandmark };

async function createHandLandmarker() {
  const vision = await FilesetResolver.forVisionTasks(HAND_LANDMARKER_WASM_URL);

  return HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      delegate: 'GPU',
      modelAssetPath: HAND_LANDMARKER_MODEL_URL,
    },
    minHandDetectionConfidence: 0.45,
    minHandPresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
    numHands: 2,
    runningMode: 'VIDEO',
  });
}
