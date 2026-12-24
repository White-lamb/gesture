import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import type { CameraInputStatus, TrackedHandLandmarkFrame } from '../../types';
import { emojiChoices, type EmojiId } from '../../../../services/cameraCharacterFace';
import { previewHeight, previewWidth, useCameraFacePreview } from '../../../../services/useCameraFacePreview';
import { HandLandmarkOverlay } from './HandLandmarkOverlay';
import './GameStage.css';

const HandStage = lazy(() => import('./HandStage'));

interface GameStageProps {
  cameraStatus: CameraInputStatus;
  hands: TrackedHandLandmarkFrame[];
  mirrored: boolean;
  showHandModels: boolean;
  videoRef: RefObject<HTMLVideoElement>;
}

export function GameStage({
  cameraStatus,
  hands,
  mirrored,
  showHandModels,
  videoRef,
}: GameStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [emoji, setEmoji] = useState<EmojiId>('smile');
  const { canvas, message, tracked, start, stop } = useCameraFacePreview(emoji, mirrored, false, 0.94);

  useEffect(() => {
    const video = videoRef.current;
    if (cameraStatus !== 'running' || !video || !(video.srcObject instanceof MediaStream)) return;
    const [track] = video.srcObject.getVideoTracks();
    if (!track) return;
    start(video, track);
    return stop;
  }, [cameraStatus, start, stop, videoRef]);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || cameraStatus !== 'running') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    drag.current = { id: event.pointerId, x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || drag.current.id !== event.pointerId || !stageRef.current) return;
    const { left, top, width, height } = stageRef.current.getBoundingClientRect();
    const preview = event.currentTarget.getBoundingClientRect();
    setPosition({
      x: fraction(event.clientX - left - drag.current.x, width - preview.width),
      y: fraction(event.clientY - top - drag.current.y, height - preview.height),
    });
  }

  return (
    <div ref={stageRef} className="game-stage" aria-label="摄像头手势识别舞台">
      <div
        className={
          cameraStatus === 'running'
            ? 'game-stage__camera game-stage__camera--live'
            : 'game-stage__camera'
        }
      >
        <div
          className={showHandModels ? 'game-stage__preview' : 'game-stage__full-video'}
          role={showHandModels ? 'group' : undefined}
          aria-label={showHandModels ? '摄像头预览' : undefined}
          style={showHandModels && position ? {
            left: `calc((100% - var(--preview-width)) * ${position.x})`,
            right: 'auto',
            top: `calc((100% - var(--preview-height)) * ${position.y})`,
          } : undefined}
          onPointerDown={showHandModels ? startDrag : undefined}
          onPointerMove={showHandModels ? moveDrag : undefined}
          onLostPointerCapture={() => { drag.current = null; }}
        >
          <video ref={videoRef} muted playsInline hidden />
          <canvas ref={canvas} className="game-stage__masked-preview"
            width={previewWidth} height={previewHeight} role="img" aria-label="Emoji 摄像头预览"
            hidden={cameraStatus !== 'running'} />
          {showHandModels && cameraStatus === 'running' && tracked && (
            <HandLandmarkOverlay hands={hands} videoRef={videoRef} />
          )}
          {cameraStatus === 'running' && <>
            {!tracked && <small className="game-stage__mask-message" role="status">{message}</small>}
            <select className="game-stage__emoji" aria-label="选择 Emoji" value={emoji}
              onPointerDown={event => event.stopPropagation()}
              onChange={event => setEmoji(event.currentTarget.value as EmojiId)}>
              {emojiChoices.map(choice => (
                <option key={choice.id} value={choice.id} aria-label={choice.label}>{choice.glyph}</option>
              ))}
            </select>
          </>}
        </div>
        {showHandModels && cameraStatus === 'running' && (
          <Suspense fallback={<span className="game-stage__model-status" role="status">正在加载手部模型</span>}>
            <HandStage videoRef={videoRef} hands={hands} mirrored={mirrored} />
          </Suspense>
        )}
        <div className="game-stage__camera-grid" />
        {cameraStatus === 'starting' ? (
          <div className="game-stage__loading" role="status" aria-live="polite">
            <span />
            <b>正在启动摄像头与手势模型</b>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function fraction(value: number, available: number) {
  return available > 0 ? Math.max(0, Math.min(1, value / available)) : 0;
}
