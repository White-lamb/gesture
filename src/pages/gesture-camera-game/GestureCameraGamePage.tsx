import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { publicAsset } from '../../app/publicAssets';
import { CameraControls } from './components/camera-controls/CameraControls';
import { GameBack } from '../../app/GameBack';
import { GameHud } from './components/game-hud/GameHud';
import { GamePhaseOverlay } from './components/game-phase-overlay/GamePhaseOverlay';
import { GameStage } from './components/game-stage/GameStage';
import { GestureDebugPanel } from './components/gesture-debug-panel/GestureDebugPanel';
import { GestureTrainingPanel } from './components/gesture-training-panel/GestureTrainingPanel';
import { StatusBar } from './components/status-bar/StatusBar';
import { PHASE_TWO_STATUS } from './constants';
import { useGestureGameSession } from './hooks/useGestureGameSession';
import { useGestureMatcher } from './hooks/useGestureMatcher';
import { useHandCameraInput } from './hooks/useHandCameraInput';
import type { CameraInputStatus, GestureTrainingDataset } from './types';
import {
  createGestureDefinitionFromDataset,
  readRecognitionDatasets,
  readTrainingWorkspaceDatasets,
  TRAINING_WORKSPACE_DATASETS_CHANGE_EVENT,
} from './utils/gesture-training-store';
import './GestureCameraGamePage.css';

export function GestureCameraGamePage() {
  const handInput = useHandCameraInput();
  const cameraControlsRef = useRef<HTMLDivElement>(null);
  const [cameraControlsBottom, setCameraControlsBottom] = useState<number>();
  const mode = getGesturePageMode();
  const recognitionDatasets = useMemo(() => readRecognitionDatasets(), []);
  const recognitionGestureLibrary = useMemo(
    () => recognitionDatasets.map(createGestureDefinitionFromDataset),
    [recognitionDatasets],
  );
  const [trainingDatasets, setTrainingDatasets] = useState<GestureTrainingDataset[]>(() =>
    readTrainingWorkspaceDatasets(),
  );
  const gestureMatch = useGestureMatcher(
    handInput.fingers,
    handInput.handsCount,
    handInput.handLandmarks,
    recognitionDatasets,
  );
  const gameSession = useGestureGameSession({
    cameraStatus: handInput.status,
    gestureLibrary: recognitionGestureLibrary,
    matchState: gestureMatch,
  });
  const status = {
    ...PHASE_TWO_STATUS,
    mode: mode === 'training' ? '手势训练' : PHASE_TWO_STATUS.mode,
    cameraLabel: cameraStatusLabel(handInput.status),
    handsLabel: gestureStatusLabel(gestureMatch.isStableMatch),
  };

  useLayoutEffect(() => {
    const controls = cameraControlsRef.current;
    if (!controls) return;
    const update = () => setCameraControlsBottom(controls.offsetTop + controls.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(controls);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    if (mode !== 'training') {
      return undefined;
    }

    const syncTrainingDatasets = () => setTrainingDatasets(readTrainingWorkspaceDatasets());

    window.addEventListener(TRAINING_WORKSPACE_DATASETS_CHANGE_EVENT, syncTrainingDatasets);
    window.addEventListener('storage', syncTrainingDatasets);

    return () => {
      window.removeEventListener(TRAINING_WORKSPACE_DATASETS_CHANGE_EVENT, syncTrainingDatasets);
      window.removeEventListener('storage', syncTrainingDatasets);
    };
  }, [mode]);

  return (
    <section className="gesture-game-page" aria-label="摄像头手势识别游戏">
      <div
        className="gesture-game-page__stage"
        data-camera-running={handInput.status === 'running'}
        style={{
          '--playground-bg': `url(${publicAsset('gesture-camera-game/gesture-playground-bg.png')})`,
          '--camera-controls-bottom': cameraControlsBottom === undefined ? undefined : `${cameraControlsBottom}px`,
        } as CSSProperties}
      >
        <GameBack />
        <CameraControls
          controlsRef={cameraControlsRef}
          errorMessage={handInput.errorMessage}
          mirrored={handInput.mirrored}
          status={handInput.status}
          onMirrorChange={handInput.setMirrored}
          onStart={handInput.start}
          onStop={handInput.stop}
        />
        {mode === 'training' ? (
          <GestureTrainingPanel
            cameraStatus={handInput.status}
            handLandmarks={handInput.handLandmarks}
            mirrored={handInput.mirrored}
            trainingDatasets={trainingDatasets}
            onTrainingDatasetsChange={setTrainingDatasets}
          />
        ) : (
          <>
            <GameHud
              cameraStatus={handInput.status}
              session={gameSession.session}
              onReset={gameSession.reset}
              onStart={gameSession.start}
            />
            <GamePhaseOverlay
              session={gameSession.session}
              onReset={gameSession.reset}
              onRestart={gameSession.start}
            />
            <GestureDebugPanel matchState={gestureMatch} />
          </>
        )}
        <GameStage
          cameraStatus={handInput.status}
          hands={handInput.handLandmarks}
          mirrored={handInput.mirrored}
          showHandModels={mode === 'game'}
          videoRef={handInput.videoRef}
        />
        <StatusBar status={status} />
      </div>
    </section>
  );
}

function getGesturePageMode() {
  const params = new URLSearchParams(window.location.search);
  return params.get('training') === '1' ? 'training' : 'game';
}

function cameraStatusLabel(status: CameraInputStatus) {
  if (status === 'running') return '摄像头运行中';
  if (status === 'starting') return '摄像头启动中';
  if (status === 'error') return '摄像头异常';
  return '摄像头待启动';
}

function gestureStatusLabel(isStableMatch: boolean) {
  return isStableMatch ? '手势稳定命中' : '等待手势';
}
