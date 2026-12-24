import { useEffect, useMemo, useRef, useState } from 'react';
import { GESTURE_STABLE_HOLD_MS } from '../constants';
import type {
  AnyGestureId,
  FingerInput,
  GestureTrainingDataset,
  HandLandmarkFrame,
  StableGestureMatch,
} from '../types';
import { getBestGestureMatch, recognizeGestures } from '../utils/gesture-recognition';

export function useGestureMatcher(
  fingers: FingerInput[],
  handsCount: number,
  handLandmarks: HandLandmarkFrame[] = [],
  trainingDatasets: GestureTrainingDataset[] = [],
): StableGestureMatch {
  const matchedSinceRef = useRef(0);
  const previousMatchIdRef = useRef<AnyGestureId | null>(null);
  const [now, setNow] = useState(() => performance.now());
  const matches = useMemo(
    () => recognizeGestures(fingers, handsCount, handLandmarks, trainingDatasets),
    [fingers, handLandmarks, handsCount, trainingDatasets],
  );
  const activeMatch = getBestGestureMatch(matches);

  useEffect(() => {
    const nextMatchId = activeMatch?.gesture.id ?? null;

    if (nextMatchId !== previousMatchIdRef.current) {
      previousMatchIdRef.current = nextMatchId;
      matchedSinceRef.current = nextMatchId ? performance.now() : 0;
      setNow(performance.now());
    }
  }, [activeMatch?.gesture.id]);

  useEffect(() => {
    if (!activeMatch) {
      return undefined;
    }

    const frameId = window.requestAnimationFrame(() => setNow(performance.now()));

    return () => window.cancelAnimationFrame(frameId);
  }, [activeMatch, now]);

  const heldMs = activeMatch && matchedSinceRef.current ? now - matchedSinceRef.current : 0;

  return {
    activeMatch,
    heldMs,
    isStableMatch: Boolean(activeMatch && heldMs >= GESTURE_STABLE_HOLD_MS),
    matches,
    requiredHoldMs: GESTURE_STABLE_HOLD_MS,
  };
}
