import {
  FilesetResolver,
  GestureRecognizer,
  type GestureRecognizerResult,
} from '@mediapipe/tasks-vision';
import { CUSTOM_GESTURE_MODEL_PATH } from '../constants';
import type { ModelGesturePrediction } from '../types';
import { mapGestureCategoryNameToGestureId } from '../utils/gesture-model-mapping';

const GESTURE_RECOGNIZER_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';

let gestureRecognizerPromise: Promise<GestureRecognizer> | null = null;

export async function loadCustomGestureRecognizer(modelAssetPath = CUSTOM_GESTURE_MODEL_PATH) {
  if (!gestureRecognizerPromise) {
    gestureRecognizerPromise = createCustomGestureRecognizer(modelAssetPath);
  }

  return gestureRecognizerPromise;
}

export function recognizeVideoGesture(
  gestureRecognizer: GestureRecognizer,
  video: HTMLVideoElement,
  timestampMs: number,
): GestureRecognizerResult {
  return gestureRecognizer.recognizeForVideo(video, timestampMs);
}

export function extractModelGesturePredictions(
  result: GestureRecognizerResult,
): ModelGesturePrediction[] {
  return result.gestures.flatMap((handGestures) =>
    handGestures.flatMap((category) => {
      const gestureId = mapGestureCategoryNameToGestureId(category.categoryName);

      return gestureId
        ? [
            {
              confidence: category.score,
              gestureId,
              source: 'custom-model' as const,
            },
          ]
        : [];
    }),
  );
}

export type { GestureRecognizer, GestureRecognizerResult };

async function createCustomGestureRecognizer(modelAssetPath: string) {
  const vision = await FilesetResolver.forVisionTasks(GESTURE_RECOGNIZER_WASM_URL);

  return GestureRecognizer.createFromOptions(vision, {
    baseOptions: {
      delegate: 'GPU',
      modelAssetPath,
    },
    cannedGesturesClassifierOptions: {
      scoreThreshold: 0.5,
    },
    customGesturesClassifierOptions: {
      scoreThreshold: 0.5,
    },
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    numHands: 2,
    runningMode: 'VIDEO',
  });
}
