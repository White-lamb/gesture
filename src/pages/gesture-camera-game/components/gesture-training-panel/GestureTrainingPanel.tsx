import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CameraInputStatus,
  CustomGestureId,
  GestureTrainingDataset,
  GestureTrainingSample,
  GestureVisualAsset,
  HandLandmarkFrame,
} from '../../types';
import {
  assetValueFromAsset,
  buildGestureAsset,
  deleteTrainingWorkspaceDataset,
  readTrainingWorkspaceDatasets,
  writeTrainingWorkspaceDataset,
} from '../../utils/gesture-training-store';
import './GestureTrainingPanel.css';
import { LandmarkPreviewCanvas } from './LandmarkPreviewCanvas';

const CAPTURE_COUNTDOWN_SECONDS = 3;
const CAPTURE_INTERVAL_MS = 125;
const TARGET_CAPTURE_SAMPLES = 48;

type CapturePhase = 'idle' | 'countdown' | 'recording' | 'ready';

interface GestureTrainingPanelProps {
  cameraStatus: CameraInputStatus;
  handLandmarks: HandLandmarkFrame[];
  mirrored: boolean;
  trainingDatasets: GestureTrainingDataset[];
  onTrainingDatasetsChange: (datasets: GestureTrainingDataset[]) => void;
}

export function GestureTrainingPanel({
  cameraStatus,
  handLandmarks,
  mirrored,
  trainingDatasets,
  onTrainingDatasetsChange,
}: GestureTrainingPanelProps) {
  const [gestureId, setGestureId] = useState<CustomGestureId>(() => createDefaultCustomGestureId());
  const [label, setLabel] = useState('未命名手势');
  const [assetType, setAssetType] = useState<GestureVisualAsset['type']>(
    'emoji',
  );
  const [assetValue, setAssetValue] = useState('✋');
  const [samples, setSamples] = useState<GestureTrainingSample[]>(() =>
    trainingDatasets.flatMap((dataset) => dataset.samples),
  );
  const [recordingSamples, setRecordingSamples] = useState<GestureTrainingSample[]>([]);
  const [capturePhase, setCapturePhase] = useState<CapturePhase>('idle');
  const [countdown, setCountdown] = useState(CAPTURE_COUNTDOWN_SECONDS);
  const [feedback, setFeedback] = useState('点击后等待 3 秒开始自动采集，收满样本后即可导出。');
  const latestCaptureStateRef = useRef({
    gestureId,
    handLandmarks,
    mirrored,
  });
  const recordingSamplesRef = useRef<GestureTrainingSample[]>([]);
  const canStartRecording = cameraStatus === 'running';
  const hasReadableHand = handLandmarks.length > 0;
  const recording = capturePhase === 'recording';
  const asset = useMemo(
    () => buildGestureAsset(assetType, assetValue),
    [assetType, assetValue],
  );
  const currentGestureSamples = samples.filter((sample) => sample.gestureId === gestureId);
  const gestureSets = useMemo(
    () => buildGestureSets(samples, trainingDatasets),
    [samples, trainingDatasets],
  );

  useEffect(() => {
    latestCaptureStateRef.current = {
      gestureId,
      handLandmarks,
      mirrored,
    };
  }, [gestureId, handLandmarks, mirrored]);

  useEffect(() => {
    recordingSamplesRef.current = recordingSamples;
  }, [recordingSamples]);

  const resetCurrentCapture = useCallback(() => {
    setRecordingSamples([]);
    recordingSamplesRef.current = [];
  }, []);

  const createNewGestureDraft = useCallback(() => {
    resetCurrentCapture();
    setGestureId(createDefaultCustomGestureId());
    setLabel('未命名手势');
    setAssetType('emoji');
    setAssetValue('✋');
    setCapturePhase('idle');
    setCountdown(CAPTURE_COUNTDOWN_SECONDS);
    setFeedback('已生成新的手势 ID，可以开始采集。');
  }, [resetCurrentCapture]);

  const captureSample = useCallback(() => {
    const latestCaptureState = latestCaptureStateRef.current;

    if (latestCaptureState.handLandmarks.length === 0) {
      setFeedback(`采集中：未读到手部，继续等待可用帧。已记录 ${recordingSamplesRef.current.length}/${TARGET_CAPTURE_SAMPLES}`);
      return;
    }

    setRecordingSamples((currentSamples) => {
      if (currentSamples.length >= TARGET_CAPTURE_SAMPLES) {
        return currentSamples;
      }

      const nextSample: GestureTrainingSample = {
        createdAt: new Date().toISOString(),
        gestureId: latestCaptureState.gestureId,
        hands: latestCaptureState.handLandmarks.map((hand) => ({
          handedness: hand.handedness,
          landmarks: hand.landmarks.map((landmark) => ({ ...landmark })),
        })),
        mirrored: latestCaptureState.mirrored,
      };
      const nextSamples = [...currentSamples, nextSample];

      recordingSamplesRef.current = nextSamples;
      setFeedback(`采集中：已记录 ${nextSamples.length}/${TARGET_CAPTURE_SAMPLES}，请继续保持这个手势。`);
      return nextSamples;
    });
  }, []);

  const startCountdownCapture = useCallback(() => {
    if (!canStartRecording) {
      setFeedback('摄像头运行后才能开始采集。');
      return;
    }

    resetCurrentCapture();
    setCountdown(CAPTURE_COUNTDOWN_SECONDS);
    setCapturePhase('countdown');
    setFeedback('3 秒后开始记录，请先把双手或单手摆到位。');
  }, [canStartRecording, resetCurrentCapture]);

  const cancelCapture = useCallback(() => {
    resetCurrentCapture();
    setCapturePhase('idle');
    setCountdown(CAPTURE_COUNTDOWN_SECONDS);
    setFeedback('本轮采集已取消。');
  }, [resetCurrentCapture]);

  const exportRecordedSamples = useCallback(() => {
    if (recordingSamples.length === 0) {
      setFeedback('没有可导出的有效样本，请重新采集。');
      return;
    }

    const otherSamples = samples.filter((sample) => sample.gestureId !== gestureId);
    const nextGestureSamples = [...currentGestureSamples, ...recordingSamples];
    const nextSamples = [...otherSamples, ...nextGestureSamples];

    setSamples(nextSamples);
    saveTrainingWorkspaceDataset(gestureId, label, asset, nextGestureSamples, onTrainingDatasetsChange);
    exportDataset(gestureId, label, asset, nextGestureSamples);
    resetCurrentCapture();
    setGestureId(createDefaultCustomGestureId());
    setLabel('未命名手势');
    setAssetType('emoji');
    setAssetValue('✋');
    setCapturePhase('idle');
    setFeedback(`已导出 ${recordingSamples.length} 帧，本手势共 ${nextGestureSamples.length} 帧；已自动准备下一个新手势 ID。`);
  }, [
    asset,
    currentGestureSamples,
    gestureId,
    label,
    onTrainingDatasetsChange,
    resetCurrentCapture,
    recordingSamples,
    samples,
  ]);

  useEffect(() => {
    setSamples(trainingDatasets.flatMap((dataset) => dataset.samples));
  }, [trainingDatasets]);

  useEffect(() => {
    if (capturePhase !== 'countdown') {
      return undefined;
    }

    if (countdown <= 0) {
      setCapturePhase('recording');
      setFeedback(`开始记录：需要 ${TARGET_CAPTURE_SAMPLES} 个可用关键点样本。`);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setCountdown((currentCountdown) => currentCountdown - 1);
      setFeedback(`${Math.max(countdown - 1, 0)} 秒后开始记录，请保持准备姿态。`);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [capturePhase, countdown]);

  useEffect(() => {
    if (capturePhase !== 'recording') {
      return undefined;
    }

    const timer = window.setInterval(captureSample, CAPTURE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [capturePhase, captureSample]);

  useEffect(() => {
    if (capturePhase !== 'recording' || recordingSamples.length < TARGET_CAPTURE_SAMPLES) {
      return;
    }

    setCapturePhase('ready');
    setFeedback(`已采集 ${recordingSamples.length} 帧，可以导出并保留在训练工作区。`);
  }, [capturePhase, recordingSamples]);

  const phaseLabel = getCapturePhaseLabel(capturePhase, canStartRecording);

  return (
    <aside className="gesture-training-panel" aria-label="手势训练模式">
      <div className="gesture-training-panel__header">
        <span>手势训练模式</span>
        <b>{renderAssetPreview(asset)}</b>
      </div>

      <div className="gesture-training-panel__fields">
        <label>
          <span>名称</span>
          <input value={label} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <label>
          <span>素材</span>
          <select
            value={assetType}
            onChange={(event) => setAssetType(event.target.value as GestureVisualAsset['type'])}
          >
            <option value="emoji">Emoji</option>
            <option value="image">图片</option>
            <option value="text">文字</option>
          </select>
        </label>
        <label>
          <span>{assetType === 'image' ? '地址' : '内容'}</span>
          <input value={assetValue} onChange={(event) => setAssetValue(event.target.value)} />
        </label>
      </div>

      <div className="gesture-training-panel__privacy">
        仅记录手部关键点，不保存摄像头画面。
      </div>

      <div className="gesture-training-panel__feedback" role="status" aria-live="polite">
        {feedback}
      </div>

      <div className="gesture-training-panel__binding" aria-label="绑定状态">
        <span>自动 ID</span>
        <b>{gestureId}</b>
        <small>{hasReadableHand ? '正在读取手部' : '未读到手部'}</small>
      </div>

      <LandmarkPreviewCanvas handLandmarks={handLandmarks} />

      {capturePhase === 'countdown' ? (
        <div className="gesture-training-panel__countdown" aria-label="采集倒计时">
          <span>{countdown}</span>
          <small>准备采集</small>
        </div>
      ) : null}

      <div className="gesture-training-panel__sets" aria-label="手势集">
        <span>手势集</span>
        <div>
          {gestureSets.map((set) => (
            <button
              className={
                set.gestureId === gestureId
                  ? 'gesture-training-panel__set gesture-training-panel__set--active'
                  : 'gesture-training-panel__set'
              }
              key={set.gestureId}
              type="button"
              onClick={() => {
                setGestureId(set.gestureId);
                setLabel(set.label);
                setAssetType(set.asset.type);
                setAssetValue(assetValueFromAsset(set.asset) ?? '');
              }}
            >
              <b>{renderAssetPreview(set.asset)}</b>
              <strong>{set.label}</strong>
              <small>{set.gestureId}</small>
              <em>{set.sampleCount} 帧</em>
            </button>
          ))}
        </div>
      </div>

      <div className="gesture-training-panel__stats">
        <span>当前 {currentGestureSamples.length}</span>
        <span>本轮 {recordingSamples.length}/{TARGET_CAPTURE_SAMPLES}</span>
        <span>全部 {samples.length}</span>
        <span>{phaseLabel}</span>
      </div>

      <div className="gesture-training-panel__actions">
        {capturePhase === 'ready' ? (
          <button disabled={recordingSamples.length === 0} type="button" onClick={exportRecordedSamples}>
            导出并保留
          </button>
        ) : (
          <button
            disabled={!canStartRecording || capturePhase === 'recording'}
            type="button"
            onClick={startCountdownCapture}
          >
            {capturePhase === 'recording' ? '自动采集中' : '倒计时采集'}
          </button>
        )}
        <button
          disabled={capturePhase === 'idle'}
          type="button"
          onClick={capturePhase === 'ready' ? startCountdownCapture : cancelCapture}
        >
          {capturePhase === 'ready' ? '重新采集' : '取消'}
        </button>
        <button
          disabled={currentGestureSamples.length === 0 && recordingSamples.length === 0}
          type="button"
          onClick={() => {
            clearGestureSamples(gestureId, setSamples, onTrainingDatasetsChange);
            resetCurrentCapture();
            setCapturePhase('idle');
            setFeedback(`${gestureId} 已从当前训练样本清空。`);
          }}
        >
          清空
        </button>
        <button disabled={capturePhase !== 'idle'} type="button" onClick={createNewGestureDraft}>
          新建
        </button>
      </div>
    </aside>
  );
}

function renderAssetPreview(asset: GestureVisualAsset) {
  if (asset.type === 'image') {
    return asset.src ? <img alt="" src={asset.src} /> : '图';
  }

  return asset.value || '•';
}

function createDefaultCustomGestureId(): CustomGestureId {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `custom-${crypto.randomUUID()}`;
  }

  return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildGestureSets(samples: GestureTrainingSample[], trainingDatasets: GestureTrainingDataset[]) {
  const datasetMetaById = new Map(trainingDatasets.map((dataset) => [dataset.gestureId, dataset]));
  const sampleCountByGesture = samples.reduce((counts, sample) => {
    counts.set(sample.gestureId, (counts.get(sample.gestureId) ?? 0) + 1);
    return counts;
  }, new Map<CustomGestureId, number>());

  return [...sampleCountByGesture.entries()].map(([gestureId, sampleCount]) => {
    const dataset = datasetMetaById.get(gestureId);

    return {
      asset: dataset?.asset ?? ({ type: 'text', value: gestureId } as const),
      gestureId,
      label: dataset?.label ?? '未命名手势',
      sampleCount,
    };
  });
}

function getCapturePhaseLabel(capturePhase: CapturePhase, canStartRecording: boolean) {
  if (capturePhase === 'countdown') {
    return '倒计时';
  }

  if (capturePhase === 'recording') {
    return '采集中';
  }

  if (capturePhase === 'ready') {
    return '待导出';
  }

  return canStartRecording ? '可开始' : '摄像头未开';
}

function clearGestureSamples(
  gestureId: CustomGestureId,
  setSamples: React.Dispatch<React.SetStateAction<GestureTrainingSample[]>>,
  onTrainingDatasetsChange: (datasets: GestureTrainingDataset[]) => void,
) {
  setSamples((samples) => samples.filter((sample) => sample.gestureId !== gestureId));
  deleteTrainingWorkspaceDataset(gestureId);
  onTrainingDatasetsChange(readTrainingWorkspaceDatasets());
}

function exportDataset(
  gestureId: CustomGestureId,
  label: string,
  asset: GestureVisualAsset,
  samples: GestureTrainingSample[],
) {
  const dataset: GestureTrainingDataset = {
    asset,
    exportedAt: new Date().toISOString(),
    gestureId,
    label,
    sampleType: 'hand-landmarks',
    samples,
    schemaVersion: 1,
    source: 'local',
  };
  const blob = new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${gestureId}.landmarks.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function saveTrainingWorkspaceDataset(
  gestureId: CustomGestureId,
  label: string,
  asset: GestureVisualAsset,
  samples: GestureTrainingSample[],
  onTrainingDatasetsChange: (datasets: GestureTrainingDataset[]) => void,
) {
  writeTrainingWorkspaceDataset({
    asset,
    exportedAt: new Date().toISOString(),
    gestureId,
    label,
    sampleType: 'hand-landmarks',
    samples,
    schemaVersion: 1,
    source: 'local',
  });
  onTrainingDatasetsChange(readTrainingWorkspaceDatasets());
}
