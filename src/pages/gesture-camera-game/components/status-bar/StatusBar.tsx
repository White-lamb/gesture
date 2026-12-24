import type { PhaseStatus } from '../../types';
import './StatusBar.css';

interface StatusBarProps {
  status: PhaseStatus;
}

export function StatusBar({ status }: StatusBarProps) {
  return (
    <div className="phase-status" aria-label="游戏状态">
      <span>
        <b>{status.phase}</b>
      </span>
      <span>模式 {status.mode}</span>
      {status.cameraLabel ? <span>{status.cameraLabel}</span> : null}
      {status.handsLabel ? <span>{status.handsLabel}</span> : null}
    </div>
  );
}
