import type { StableGestureMatch } from '../../types';
import './GestureDebugPanel.css';

interface GestureDebugPanelProps {
  matchState: StableGestureMatch;
}

export function GestureDebugPanel({
  matchState,
}: GestureDebugPanelProps) {
  const progress = Math.min(1, matchState.heldMs / matchState.requiredHoldMs);
  const sourceLabel =
    matchState.activeMatch?.source === 'custom-model'
      ? '模型识别'
      : matchState.activeMatch?.source === 'landmark-sample'
        ? '样本匹配'
        : '规则兜底';

  return (
    <aside className="gesture-debug-panel" aria-label="手势识别状态">
      <div className="gesture-debug-panel__header">
        <span>阶段 2 手势识别</span>
        <b>{matchState.activeMatch ? matchState.activeMatch.gesture.emoji : '—'}</b>
      </div>
      <div className="gesture-debug-panel__hold">
        <span>{matchState.isStableMatch ? '稳定命中' : '继续保持'}</span>
        <small>{sourceLabel}</small>
        <div className="gesture-debug-panel__track">
          <i style={{ transform: `scaleX(${progress})` }} />
        </div>
      </div>
      <div className="gesture-debug-panel__grid">
        {matchState.matches.map((match) => (
          <span
            className={
              match.matched
                ? 'gesture-debug-panel__gesture gesture-debug-panel__gesture--matched'
                : 'gesture-debug-panel__gesture'
            }
            key={match.gesture.id}
            title={`${match.gesture.label} ${Math.round(match.confidence * 100)}%`}
          >
            <b>{renderGesturePreview(match.gesture)}</b>
            <small>{Math.round(match.confidence * 100)}%</small>
          </span>
        ))}
      </div>
    </aside>
  );
}

function renderGesturePreview(gesture: StableGestureMatch['matches'][number]['gesture']) {
  if (gesture.asset?.type === 'image') {
    return <img alt="" src={gesture.asset.src} />;
  }

  if (gesture.asset?.type === 'text') {
    return gesture.asset.value;
  }

  return gesture.emoji;
}
