import {
  GESTURES_PER_GROUP,
  INITIAL_TIME_LIMIT_MS,
  MIN_TIME_LIMIT_MS,
  TIME_LIMIT_STEP_MS,
} from '../constants';
import type { AnyGestureId, GestureDefinition, GestureGameResult, GestureRound } from '../types';

export type RandomSource = () => number;

export function calculateTimeLimitMs(groupIndex: number) {
  const completedGroups = Math.max(0, Math.floor(groupIndex));
  const nextLimit = INITIAL_TIME_LIMIT_MS - completedGroups * TIME_LIMIT_STEP_MS;

  return Math.max(MIN_TIME_LIMIT_MS, nextLimit);
}

export function createGestureRound(
  groupIndex: number,
  gestureLibrary: GestureDefinition[] = [],
  random: RandomSource = Math.random,
): GestureRound {
  const gestures = pickUniqueGestures(gestureLibrary, GESTURES_PER_GROUP, random);

  return {
    activeIndex: 0,
    completedIds: [],
    gestures,
    groupIndex,
    timeLimitMs: calculateTimeLimitMs(groupIndex),
  };
}

export function completeActiveGesture(round: GestureRound): GestureRound {
  const activeGesture = getActiveGesture(round);

  if (!activeGesture || round.completedIds.includes(activeGesture.id)) {
    return round;
  }

  return {
    ...round,
    activeIndex: Math.min(round.activeIndex + 1, round.gestures.length),
    completedIds: [...round.completedIds, activeGesture.id],
  };
}

export function getActiveGesture(round: GestureRound) {
  return round.gestures[round.activeIndex] ?? null;
}

export function isRoundComplete(round: GestureRound) {
  return round.completedIds.length === round.gestures.length;
}

export function getRoundProgress(round: GestureRound) {
  return {
    activeNumber: Math.min(round.activeIndex + 1, round.gestures.length),
    completed: round.completedIds.length,
    total: round.gestures.length,
  };
}

export function createTimeoutResult(round: GestureRound, completedGroups: number): GestureGameResult {
  return {
    completedGestures: completedGroups * GESTURES_PER_GROUP + round.completedIds.length,
    completedGroups,
    endedReason: 'timeout',
    failedGesture: getActiveGesture(round),
    finalTimeLimitMs: round.timeLimitMs,
  };
}

export function assertGestureLibraryReady(
  gestureLibrary: GestureDefinition[] = [],
  groupSize = GESTURES_PER_GROUP,
) {
  const uniqueGestureIds = new Set<AnyGestureId>();

  for (const gesture of gestureLibrary) {
    uniqueGestureIds.add(gesture.id);
  }

  if (uniqueGestureIds.size < groupSize) {
    throw new Error(`手势库至少需要 ${groupSize} 个不重复手势。`);
  }
}

function pickUniqueGestures(
  gestureLibrary: GestureDefinition[],
  groupSize: number,
  random: RandomSource,
) {
  assertGestureLibraryReady(gestureLibrary, groupSize);

  const pool = [...gestureLibrary];
  const selected: GestureDefinition[] = [];

  while (selected.length < groupSize) {
    const selectedIndex = Math.floor(normalizeRandom(random()) * pool.length);
    const [gesture] = pool.splice(selectedIndex, 1);

    selected.push(gesture);
  }

  return selected;
}

function normalizeRandom(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(Math.max(value, 0), 0.999999999);
}
