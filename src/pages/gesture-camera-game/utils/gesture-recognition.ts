import {
  DEFAULT_GESTURE_RECOGNITION_SOURCE,
  GESTURE_MATCH_CONFIDENCE_THRESHOLD,
} from '../constants';
import type {
  AnyGestureId,
  FingerInput,
  FingerName,
  GestureId,
  GestureMatch,
  GestureTrainingDataset,
  HandLandmarkFrame,
  HandLandmarkPoint,
  Point,
} from '../types';
import { createGestureDefinitionFromDataset } from './gesture-training-store';

type HandFingerMap = Map<string, Set<FingerName>>;
type HandPointMap = Map<string, FingerInput[]>;

export function recognizeGestures(
  fingers: FingerInput[],
  handsCount: number,
  handLandmarks: HandLandmarkFrame[] = [],
  trainingDatasets: GestureTrainingDataset[] = [],
): GestureMatch[] {
  const handFingerMap = buildHandFingerMap(fingers);
  const handPointMap = buildHandPointMap(fingers);
  const gestureLibrary = trainingDatasets.map(createGestureDefinitionFromDataset);

  return gestureLibrary.map((gesture) => {
    const seededConfidence = scoreTrainingGesture(gesture.id, handLandmarks, trainingDatasets);
    const ruleConfidence = scoreGesture(gesture.id, fingers, handsCount, handFingerMap, handPointMap);
    const confidence = Math.max(ruleConfidence, seededConfidence);

    return {
      confidence,
      gesture,
      matched: confidence >= GESTURE_MATCH_CONFIDENCE_THRESHOLD,
      source: seededConfidence > ruleConfidence ? 'landmark-sample' : DEFAULT_GESTURE_RECOGNITION_SOURCE,
    };
  });
}

export function getBestGestureMatch(matches: GestureMatch[]) {
  const bestMatch = [...matches].sort((a, b) => b.confidence - a.confidence)[0] ?? null;

  return bestMatch?.matched ? bestMatch : null;
}

function scoreGesture(
  gestureId: AnyGestureId,
  fingers: FingerInput[],
  handsCount: number,
  handFingerMap: HandFingerMap,
  handPointMap: HandPointMap,
) {
  if (handsCount <= 0) {
    return 0;
  }

  if (gestureId === 'fist') {
    return fingers.length === 0 ? 0.92 : 0;
  }

  if (gestureId === 'open-palm') {
    return handsWithAtLeast(handFingerMap, 4) >= 1 ? 0.86 : 0;
  }

  if (gestureId === 'ok-hand') {
    return hasOkHand(handFingerMap, handPointMap) ? 0.82 : 0;
  }

  if (gestureId === 'victory') {
    return hasAnyHandWithOnly(handFingerMap, ['index', 'middle']) ? 0.88 : 0;
  }

  if (gestureId === 'call-me') {
    return hasAnyHandWithOnly(handFingerMap, ['thumb', 'pinky']) ? 0.88 : 0;
  }

  if (gestureId === 'love-you') {
    return hasAnyHandWithOnly(handFingerMap, ['thumb', 'index', 'pinky']) ? 0.88 : 0;
  }

  if (gestureId === 'finger-heart') {
    return hasFingerHeart(handFingerMap, handPointMap) ? 0.8 : 0;
  }

  if (gestureId === 'index-up') {
    return hasAnyHandWithOnly(handFingerMap, ['index']) ? 0.88 : 0;
  }

  if (gestureId === 'thumbs-up') {
    return hasAnyHandWithOnly(handFingerMap, ['thumb']) ? 0.86 : 0;
  }

  if (gestureId === 'hand-heart') {
    return handsCount >= 2 && hasTwoHandsClose(handPointMap, 0.38) ? 0.76 : 0;
  }

  if (gestureId === 'folded-hands') {
    return handsCount >= 2 && hasTwoHandsClose(handPointMap, 0.22) && totalVisibleFingers(handFingerMap) >= 4
      ? 0.74
      : 0;
  }

  return 0;
}

export function scoreTrainingGesture(
  gestureId: AnyGestureId,
  handLandmarks: HandLandmarkFrame[],
  trainingDatasets: GestureTrainingDataset[],
) {
  if (!gestureId.startsWith('custom-') || handLandmarks.length === 0) {
    return 0;
  }

  const dataset = trainingDatasets.find((trainingDataset) => trainingDataset.gestureId === gestureId);

  if (!dataset) {
    return 0;
  }

  let bestDistance = Number.POSITIVE_INFINITY;

  for (const sample of dataset.samples) {
    for (const currentHand of handLandmarks) {
      for (const sampleHand of sample.hands) {
        if (currentHand.landmarks.length !== 21 || sampleHand.landmarks.length !== 21) {
          continue;
        }

        bestDistance = Math.min(
          bestDistance,
          averageFeatureDistance(extractGestureFeatures(currentHand.landmarks), extractGestureFeatures(sampleHand.landmarks)),
        );
      }
    }
  }

  if (!Number.isFinite(bestDistance)) {
    return 0;
  }

  return clamp(1 - bestDistance / 0.42, 0, 0.94);
}

function extractGestureFeatures(landmarks: HandLandmarkPoint[]) {
  const fingerTips = [4, 8, 12, 16, 20];
  const fingerJoints = [3, 6, 10, 14, 18];
  const fingerRoots = [2, 5, 9, 13, 17];
  const scale = handBoxDiagonal(landmarks);
  const features: number[] = [];

  for (let index = 0; index < fingerTips.length; index += 1) {
    const tip = landmarks[fingerTips[index]];
    const joint = landmarks[fingerJoints[index]];
    const root = landmarks[fingerRoots[index]];

    features.push(
      jointCosine(root, joint, tip),
      point2dDistance(tip, landmarks[0]) / scale,
      point2dDistance(tip, root) / scale,
    );
  }

  for (let index = 0; index < fingerTips.length - 1; index += 1) {
    features.push(point2dDistance(landmarks[fingerTips[index]], landmarks[fingerTips[index + 1]]) / scale);
  }

  features.push(
    point2dDistance(landmarks[4], landmarks[8]) / scale,
    point2dDistance(landmarks[4], landmarks[12]) / scale,
    point2dDistance(landmarks[8], landmarks[12]) / scale,
    point2dDistance(landmarks[8], landmarks[20]) / scale,
    point2dDistance(landmarks[5], landmarks[17]) / scale,
  );

  return features;
}

function averageFeatureDistance(first: number[], second: number[]) {
  const total = first.reduce((sum, value, index) => sum + Math.abs(value - second[index]), 0);

  return total / Math.max(1, first.length);
}

function point2dDistance(first: HandLandmarkPoint, second: HandLandmarkPoint) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function jointCosine(first: HandLandmarkPoint, center: HandLandmarkPoint, last: HandLandmarkPoint) {
  const firstVector = { x: first.x - center.x, y: first.y - center.y };
  const lastVector = { x: last.x - center.x, y: last.y - center.y };
  const firstLength = Math.hypot(firstVector.x, firstVector.y) || 1;
  const lastLength = Math.hypot(lastVector.x, lastVector.y) || 1;

  return (firstVector.x * lastVector.x + firstVector.y * lastVector.y) / (firstLength * lastLength);
}

function handBoxDiagonal(landmarks: HandLandmarkPoint[]) {
  const bounds = landmarks.reduce(
    (currentBounds, landmark) => ({
      maxX: Math.max(currentBounds.maxX, landmark.x),
      maxY: Math.max(currentBounds.maxY, landmark.y),
      minX: Math.min(currentBounds.minX, landmark.x),
      minY: Math.min(currentBounds.minY, landmark.y),
    }),
    { maxX: -Infinity, maxY: -Infinity, minX: Infinity, minY: Infinity },
  );

  return Math.max(0.001, Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY));
}

function buildHandFingerMap(fingers: FingerInput[]) {
  const handFingerMap: HandFingerMap = new Map();

  for (const finger of fingers) {
    const handFingers = handFingerMap.get(finger.handLabel) ?? new Set<FingerName>();
    handFingers.add(finger.finger);
    handFingerMap.set(finger.handLabel, handFingers);
  }

  return handFingerMap;
}

function buildHandPointMap(fingers: FingerInput[]) {
  const handPointMap: HandPointMap = new Map();

  for (const finger of fingers) {
    const handPoints = handPointMap.get(finger.handLabel) ?? [];
    handPoints.push(finger);
    handPointMap.set(finger.handLabel, handPoints);
  }

  return handPointMap;
}

function handsWithAtLeast(handFingerMap: HandFingerMap, count: number) {
  return [...handFingerMap.values()].filter((fingers) => fingers.size >= count).length;
}

function hasAnyHandWithOnly(handFingerMap: HandFingerMap, expected: FingerName[]) {
  const expectedSet = new Set(expected);

  return [...handFingerMap.values()].some(
    (fingers) =>
      fingers.size === expectedSet.size && [...fingers].every((finger) => expectedSet.has(finger)),
  );
}

function hasCloseFingerPair(
  handPointMap: HandPointMap,
  [firstFinger, secondFinger]: [FingerName, FingerName],
  threshold: number,
) {
  return [...handPointMap.values()].some((fingers) => {
    const first = fingers.find((finger) => finger.finger === firstFinger);
    const second = fingers.find((finger) => finger.finger === secondFinger);

    return Boolean(first && second && pointDistance(first.point, second.point) <= threshold);
  });
}

function hasOkHand(handFingerMap: HandFingerMap, handPointMap: HandPointMap) {
  return [...handFingerMap.entries()].some(([handLabel, fingers]) => {
    const handPoints = handPointMap.get(handLabel);
    const relaxedOtherFingers =
      fingers.has('middle') || fingers.has('ring') || fingers.has('pinky') || fingers.size >= 3;

    return Boolean(
      handPoints &&
        fingers.has('thumb') &&
        fingers.has('index') &&
        relaxedOtherFingers &&
        hasCloseFingerPair(new Map([[handLabel, handPoints]]), ['thumb', 'index'], 0.18),
    );
  });
}

function hasFingerHeart(handFingerMap: HandFingerMap, handPointMap: HandPointMap) {
  return [...handFingerMap.entries()].some(([handLabel, fingers]) => {
    const handPoints = handPointMap.get(handLabel);

    return Boolean(
      handPoints &&
        fingers.has('thumb') &&
        fingers.has('index') &&
        fingers.size <= 2 &&
        hasCloseFingerPair(new Map([[handLabel, handPoints]]), ['thumb', 'index'], 0.2),
    );
  });
}

function totalVisibleFingers(handFingerMap: HandFingerMap) {
  return [...handFingerMap.values()].reduce((total, fingers) => total + fingers.size, 0);
}

function hasTwoHandsClose(handPointMap: HandPointMap, threshold: number) {
  const hands = [...handPointMap.values()].filter((fingers) =>
    fingers.some((finger) => finger.finger === 'thumb' || finger.finger === 'index'),
  );

  if (hands.length < 2) {
    return false;
  }

  const [firstHand, secondHand] = hands;
  const firstCenter = averagePoint(firstHand.map((finger) => finger.point));
  const secondCenter = averagePoint(secondHand.map((finger) => finger.point));

  return pointDistance(firstCenter, secondCenter) <= threshold;
}

function averagePoint(points: Point[]): Point {
  const total = points.reduce(
    (sum, point) => ({
      x: sum.x + point.x,
      y: sum.y + point.y,
    }),
    { x: 0, y: 0 },
  );

  return {
    x: total.x / Math.max(1, points.length),
    y: total.y / Math.max(1, points.length),
  };
}

function pointDistance(first: Point, second: Point) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
