import type { RefObject } from 'react';
import type { CameraInputStatus } from '../../types';
import './CameraControls.css';

interface CameraControlsProps {
  controlsRef: RefObject<HTMLDivElement>;
  errorMessage: string;
  mirrored: boolean;
  status: CameraInputStatus;
  onMirrorChange: (mirrored: boolean) => void;
  onStart: () => void;
  onStop: () => void;
}

export function CameraControls({
  controlsRef,
  errorMessage,
  mirrored,
  status,
  onMirrorChange,
  onStart,
  onStop,
}: CameraControlsProps) {
  const isRunning = status === 'running';
  const isStarting = status === 'starting';

  return (
    <div ref={controlsRef} className="camera-controls" aria-label="摄像头控制">
      <div className="camera-controls__status">
        <span className={`camera-controls__dot camera-controls__dot--${status}`} />
        {isStarting ? <span className="camera-controls__spinner" aria-hidden="true" /> : null}
        <span>{statusLabel(status)}</span>
      </div>
      {errorMessage ? <span className="camera-controls__error">{errorMessage}</span> : null}
      <label className="camera-controls__toggle">
        <input
          checked={mirrored}
          type="checkbox"
          onChange={(event) => onMirrorChange(event.target.checked)}
        />
        <span>镜像</span>
      </label>
      <button disabled={isStarting} type="button" onClick={isRunning ? onStop : onStart}>
        {isRunning ? '关闭摄像头' : isStarting ? '启动中' : '打开摄像头'}
      </button>
    </div>
  );
}

function statusLabel(status: CameraInputStatus) {
  if (status === 'running') return '摄像头运行中';
  if (status === 'starting') return '正在加载摄像头与手势模型';
  if (status === 'error') return '摄像头异常';
  return '摄像头待启动';
}
