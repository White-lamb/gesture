import type { GestureGameSession } from '../../types';
import './GamePhaseOverlay.css';

interface GamePhaseOverlayProps {
  session: GestureGameSession;
  onReset: () => void;
  onRestart: () => void;
}

export function GamePhaseOverlay({ session, onReset, onRestart }: GamePhaseOverlayProps) {
  if (session.phase === 'preparing' && session.prepCount) {
    return (
      <div className="game-phase-overlay game-phase-overlay--countdown" role="status" aria-live="polite">
        <div className="game-phase-overlay__countdown">
          <span>准备出发</span>
          <strong>{session.prepCount}</strong>
          <small>看清手势，马上开始</small>
        </div>
      </div>
    );
  }

  if (session.phase !== 'game-over' || !session.result) {
    return null;
  }

  const result = session.result;
  const score = result.completedGestures * 100 + result.completedGroups * 200;

  return (
    <div className="game-phase-overlay game-phase-overlay--result" role="dialog" aria-modal="true" aria-labelledby="gesture-game-result-title">
      <section className="game-result-card">
        <div className="game-result-card__confetti" aria-hidden="true">✦　★　✦</div>
        <span className="game-result-card__kicker">本轮结算</span>
        <h2 id="gesture-game-result-title">时间到！</h2>
        <div className="game-result-card__score">
          <small>本次得分</small>
          <strong>{score}</strong>
          <span>分</span>
        </div>
        <div className="game-result-card__stats">
          <div>
            <strong>{result.completedGestures}</strong>
            <span>完成手势</span>
          </div>
          <div>
            <strong>{result.completedGroups}</strong>
            <span>完成轮次</span>
          </div>
          <div>
            <strong>{result.finalTimeLimitMs / 1000}s</strong>
            <span>本轮时限</span>
          </div>
        </div>
        {result.failedGesture ? (
          <div className="game-result-card__missed">
            <span>差一点完成</span>
            <b>{result.failedGesture.asset?.type === 'image'
              ? <img alt="" src={result.failedGesture.asset.src} />
              : result.failedGesture.emoji}</b>
            <strong>{result.failedGesture.label}</strong>
          </div>
        ) : null}
        <div className="game-result-card__actions">
          <button type="button" className="game-result-card__primary" onClick={onRestart}>再来一局</button>
          <button type="button" className="game-result-card__secondary" onClick={onReset}>回到开始</button>
        </div>
      </section>
    </div>
  );
}
