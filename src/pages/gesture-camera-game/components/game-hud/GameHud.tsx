import type { CameraInputStatus, GestureGameSession } from '../../types';
import { getActiveGesture } from '../../utils/gesture-game-rules';
import './GameHud.css';

interface GameHudProps {
  cameraStatus: CameraInputStatus;
  session: GestureGameSession;
  onReset: () => void;
  onStart: () => void;
}

export function GameHud({
  cameraStatus,
  session,
  onReset,
  onStart,
}: GameHudProps) {
  const activeGesture = session.round ? getActiveGesture(session.round) : null;
  const timeLimitMs = session.round?.timeLimitMs ?? 1;
  const progress = session.phase === 'playing' ? session.remainingMs / timeLimitMs : 1;
  const canShowReset = session.phase !== 'idle';

  return (
    <section
      className={`game-hud${session.phase === 'idle' ? ' game-hud--idle' : ''}`}
      aria-label="游戏进度"
    >
      <div className="game-hud__eyebrow">
        <span className="game-hud__signal" aria-hidden="true" />
        <span>手势闯关</span>
        <span className="game-hud__eyebrow-line" aria-hidden="true" />
        <span>第 {session.round ? session.round.groupIndex + 1 : '--'} 轮</span>
      </div>
      <div className="game-hud__bar">
        <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress))})` }} />
      </div>

      <div className="game-hud__gestures" aria-label="当前手势组">
        {(session.round?.gestures ?? []).map((gesture) => {
          const completed = session.round?.completedIds.includes(gesture.id);
          const active = activeGesture?.id === gesture.id;

          return (
            <span
              className={[
                'game-hud__gesture',
                active ? 'game-hud__gesture--active' : '',
                completed ? 'game-hud__gesture--complete' : '',
              ].filter(Boolean).join(' ')}
              key={gesture.id}
              title={gesture.label}
            >
              {gesture.asset?.type === 'image' ? <img alt="" src={gesture.asset.src} /> : gesture.emoji}
            </span>
          );
        })}
      </div>

      {session.round && (
        <div className="game-hud__round">
          <span>第 {session.round.groupIndex + 1} 轮</span>
          <span>每手势 {timeLimitMs / 1000} 秒</span>
        </div>
      )}

      <div className="game-hud__status">
        {session.phase === 'idle' ? (
          <>
            <span>
              {session.configError || (cameraStatus === 'running' ? '摄像头已开启，可以开始' : '请先开启摄像头')}
            </span>
            <button type="button" onClick={onStart}>
              开始游戏
            </button>
          </>
        ) : null}
        {session.phase === 'playing' && activeGesture ? (
          <span>
            当前：<b>{activeGesture.label}</b>
          </span>
        ) : null}
        {session.phase === 'game-over' ? <span>查看本轮结算</span> : null}
        {canShowReset && session.phase !== 'game-over' ? (
          <button type="button" onClick={onReset}>
            退出
          </button>
        ) : null}
      </div>
    </section>
  );
}
