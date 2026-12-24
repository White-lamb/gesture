import { PROJECT_GESTURE_LIBRARY_DATASETS } from '../gesture-library';
import { GESTURE_MATCH_CONFIDENCE_THRESHOLD } from '../constants';
import type { AnyGestureId, GestureDefinition, GestureId, GestureMatch, ModelGesturePrediction } from '../types';
import { createGestureDefinitionFromDataset } from './gesture-training-store';

const CATEGORY_NAME_TO_GESTURE_ID: Record<string, GestureId> = {
  Closed_Fist: 'fist',
  fist: 'fist',
  folded_hands: 'folded-hands',
  hand_heart: 'hand-heart',
  index_up: 'index-up',
  love_you: 'love-you',
  ok_hand: 'ok-hand',
  Open_Palm: 'open-palm',
  open_palm: 'open-palm',
  Pointing_Up: 'index-up',
  thumb_up: 'thumbs-up',
  Thumb_Up: 'thumbs-up',
  Victory: 'victory',
  victory: 'victory',
  call_me: 'call-me',
  finger_heart: 'finger-heart',
  ILoveYou: 'love-you',
};

export function buildGestureMatchesFromModelPredictions(
  predictions: ModelGesturePrediction[],
  gestureLibrary: GestureDefinition[] = PROJECT_GESTURE_LIBRARY_DATASETS.map(createGestureDefinitionFromDataset),
  threshold = GESTURE_MATCH_CONFIDENCE_THRESHOLD,
): GestureMatch[] {
  const bestConfidenceByGesture = new Map<AnyGestureId, number>();

  for (const prediction of predictions) {
    const currentConfidence = bestConfidenceByGesture.get(prediction.gestureId) ?? 0;
    bestConfidenceByGesture.set(prediction.gestureId, Math.max(currentConfidence, prediction.confidence));
  }

  return gestureLibrary.map((gesture) => {
    const confidence = bestConfidenceByGesture.get(gesture.id) ?? 0;

    return {
      confidence,
      gesture,
      matched: confidence >= threshold,
      source: 'custom-model',
    };
  });
}

export function mapGestureCategoryNameToGestureId(categoryName: string): AnyGestureId | null {
  const normalized = categoryName.trim();

  if (!normalized || normalized === 'None') {
    return null;
  }

  if (isGestureId(normalized)) {
    return normalized;
  }

  return CATEGORY_NAME_TO_GESTURE_ID[normalized] ?? null;
}

function isGestureId(value: string): value is AnyGestureId {
  return value.startsWith('custom-') || PROJECT_GESTURE_LIBRARY_DATASETS.some((dataset) => dataset.gestureId === value);
}
