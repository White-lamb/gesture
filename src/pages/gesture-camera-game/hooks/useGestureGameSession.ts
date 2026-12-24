import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GESTURE_STABLE_HOLD_MS,
  GROUP_GAP_WAIT_MS,
  GESTURES_PER_GROUP,
} from '../constants';
import { createGameAudio } from '../services/gameAudio';
import type {
  CameraInputStatus,
  GestureDefinition,
  GestureGameResult,
  GestureGameSession,
  GestureRound,
  PrepCountStep,
  StableGestureMatch,
} from '../types';
import {
  completeActiveGesture,
  createGestureRound,
  createTimeoutResult,
  getActiveGesture,
  isRoundComplete,
} from '../utils/gesture-game-rules';

const PREP_COUNT_SEQUENCE: PrepCountStep[] = [1, 2, 3, 4];
const PREP_COUNT_STEP_MS = 650;

interface UseGestureGameSessionOptions {
  cameraStatus: CameraInputStatus;
  gestureLibrary: GestureDefinition[];
  matchState: StableGestureMatch;
}

export function useGestureGameSession({
  cameraStatus,
  gestureLibrary,
  matchState,
}: UseGestureGameSessionOptions) {
  const audioRef = useRef<ReturnType<typeof createGameAudio> | null>(null);
  const playingStartedAtRef = useRef(0);
  const randomRef = useRef<() => number>(() => Math.random());
  const targetMatchedSinceRef = useRef(0);
  const targetMatchedGestureIdRef = useRef<string | null>(null);
  const [session, setSession] = useState<GestureGameSession>(() => createIdleSession());

  const resetTargetMatchHold = useCallback(() => {
    targetMatchedSinceRef.current = 0;
    targetMatchedGestureIdRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      audioRef.current?.close();
      audioRef.current = null;
    };
  }, []);

  const start = useCallback(() => {
    if (cameraStatus !== 'running') {
      setSession((currentSession) => ({
        ...currentSession,
        configError: '请先开启摄像头',
      }));
      return;
    }

    if (gestureLibrary.length < GESTURES_PER_GROUP) {
      setSession((currentSession) => ({
        ...currentSession,
        configError: `手势库至少需要 ${GESTURES_PER_GROUP} 个手势 JSON，当前 ${gestureLibrary.length} 个`,
      }));
      return;
    }

    playingStartedAtRef.current = 0;
    resetTargetMatchHold();
    try {
      audioRef.current ??= createGameAudio();
      audioRef.current.start();
    } catch {
      // Gameplay remains available when the audio device cannot initialize.
    }
    setSession(createPreparingSession(0, gestureLibrary, randomRef.current));
  }, [cameraStatus, gestureLibrary, resetTargetMatchHold]);

  const reset = useCallback(() => {
    audioRef.current?.stop();
    playingStartedAtRef.current = 0;
    resetTargetMatchHold();
    setSession(createIdleSession());
  }, []);

  useEffect(() => {
    if (cameraStatus !== 'running' && session.phase !== 'idle') {
      reset();
    }
  }, [cameraStatus, reset, session.phase]);

  useEffect(() => {
    if (session.phase === 'game-over') audioRef.current?.stop();
  }, [session.phase]);

  useEffect(() => {
    if (session.phase !== 'preparing' || !session.round) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setSession((currentSession) => {
        if (currentSession.phase !== 'preparing' || currentSession.round !== session.round) {
          return currentSession;
        }

        if (!currentSession.prepCount) {
          return {
            ...currentSession,
            phase: 'playing',
          };
        }

        return advancePreparingSession(currentSession);
      });
    }, session.prepCount ? PREP_COUNT_STEP_MS : GROUP_GAP_WAIT_MS);

    return () => window.clearTimeout(timer);
  }, [session.phase, session.prepCount, session.round]);

  useEffect(() => {
    if (session.phase !== 'playing' || !session.round) {
      return undefined;
    }

    if (!playingStartedAtRef.current) {
      playingStartedAtRef.current = performance.now();
    }

    let frameId = 0;
    const tick = () => {
      const elapsedMs = performance.now() - playingStartedAtRef.current;
      const remainingMs = Math.max(0, session.round!.timeLimitMs - elapsedMs);
      const hasTimedOut = remainingMs <= 0;

      setSession((currentSession) => {
        if (currentSession.phase !== 'playing' || !currentSession.round) {
          return currentSession;
        }

        if (hasTimedOut) {
          return {
            ...currentSession,
            phase: 'game-over',
            remainingMs: 0,
            result: createTimeoutResult(currentSession.round, currentSession.completedGroups),
          };
        }

        return {
          ...currentSession,
          remainingMs,
        };
      });

      if (!hasTimedOut) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(frameId);
  }, [session.phase, session.round]);

  useEffect(() => {
    if (session.phase !== 'playing' || !session.round) {
      resetTargetMatchHold();
      return;
    }

    const activeGesture = getActiveGesture(session.round);
    const activeGestureMatch = matchState.matches.find(
      (match) => match.gesture.id === activeGesture?.id && match.matched,
    );

    if (!activeGesture || !activeGestureMatch) {
      resetTargetMatchHold();
      return;
    }

    const now = performance.now();

    if (targetMatchedGestureIdRef.current !== activeGesture.id) {
      targetMatchedGestureIdRef.current = activeGesture.id;
      targetMatchedSinceRef.current = now;
    }

    if (now - targetMatchedSinceRef.current < GESTURE_STABLE_HOLD_MS) {
      return;
    }

    if (!playingStartedAtRef.current || now - playingStartedAtRef.current >= session.round.timeLimitMs) {
      return;
    }

    const nextRound = completeActiveGesture(session.round);
    const groupComplete = isRoundComplete(nextRound);
    audioRef.current?.hit(groupComplete);
    setSession((currentSession) => {
      if (currentSession.phase !== 'playing' || currentSession.round !== session.round) {
        return currentSession;
      }

      if (groupComplete) {
        return createPreparingSession(
          currentSession.completedGroups + 1,
          gestureLibrary,
          randomRef.current,
          false,
        );
      }

      return {
        ...currentSession,
        phase: 'playing',
        remainingMs: nextRound.timeLimitMs,
        round: nextRound,
      };
    });
    playingStartedAtRef.current = 0;
    resetTargetMatchHold();
  }, [gestureLibrary, matchState.matches, resetTargetMatchHold, session.phase, session.round]);

  return {
    reset,
    session,
    start,
  };
}

function createIdleSession(): GestureGameSession {
  return {
    completedGroups: 0,
    configError: '',
    phase: 'idle',
    prepCount: null,
    remainingMs: 0,
    result: null,
    round: null,
  };
}

function createPreparingSession(
  groupIndex: number,
  gestureLibrary: GestureDefinition[],
  random: () => number,
  showCountdown = true,
): GestureGameSession {
  const round = createGestureRound(groupIndex, gestureLibrary, random);

  return {
    completedGroups: groupIndex,
    configError: '',
    phase: 'preparing',
    prepCount: showCountdown ? PREP_COUNT_SEQUENCE[0] : null,
    remainingMs: round.timeLimitMs,
    result: null,
    round,
  };
}

function advancePreparingSession(session: GestureGameSession): GestureGameSession {
  if (session.phase !== 'preparing' || !session.round || !session.prepCount) {
    return session;
  }

  const currentIndex = PREP_COUNT_SEQUENCE.indexOf(session.prepCount);
  const nextPrepCount = PREP_COUNT_SEQUENCE[currentIndex + 1] ?? null;

  if (nextPrepCount) {
    return {
      ...session,
      prepCount: nextPrepCount,
    };
  }

  return {
    ...session,
    phase: 'playing',
    prepCount: null,
    remainingMs: session.round.timeLimitMs,
  };
}
