import { useEffect, useRef, useState } from 'react';
import { GameBack } from '../../app/GameBack';
import { followDuck, followHead, type HeadPose } from './headPose';
import { advance, newRun } from './rules';
import { createGiraffeScene } from './scene';
import { createForestSounds } from './sounds';
import { publicAsset } from '../../app/publicAssets';
import { useHeadCamera } from './useHeadCamera';
import './GestureGiraffeRunPage.css';

const emojis = [
  ['🙂', '微笑'], ['😀', '大笑'], ['😁', '咧嘴笑'], ['😂', '笑哭'], ['😎', '墨镜'],
  ['😍', '爱心眼'], ['😉', '眨眼'], ['😄', '开心'], ['😆', '眯眼笑'], ['🤩', '星星眼'],
  ['😮', '惊讶'], ['😴', '睡觉'], ['😌', '放松'], ['😋', '馋嘴'], ['😜', '吐舌'],
  ['😇', '天使'], ['😢', '流泪'], ['😡', '生气'], ['😳', '脸红'], ['😵', '晕倒'],
] as const;

const scoreText = (score: number) => String(score).padStart(2, '0');

export function GestureGiraffeRunPage() {
  const camera = useHeadCamera();
  const [sounds] = useState(createForestSounds);
  const [emoji, setEmoji] = useState<string>(emojis[0][0]);
  const host = useRef<HTMLDivElement>(null);
  const run = useRef<ReturnType<typeof newRun> | null>(null);
  const neutral = useRef<HeadPose | null>(null);
  const modeRef = useRef<'idle' | 'running' | 'crashed'>('idle');
  const [mode, setMode] = useState<'idle' | 'running' | 'crashed'>('idle');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [sceneError, setSceneError] = useState(false);
  const pose = camera.pose;

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let scene: ReturnType<typeof createGiraffeScene>;
    try { scene = createGiraffeScene(node); }
    catch { setSceneError(true); return; }
    run.current = newRun();
    let last = 0, lastRender = -Infinity, animation = 0;
    function tick(now: number) {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      const frame = run.current!;
      const head = pose.current, center = neutral.current;
      const moving = modeRef.current === 'running' && head && center && !document.hidden;
      if (moving) {
        const oldScore = frame.dodged;
        advance(frame, dt, followHead(head, center, frame.headX), Math.random, followDuck(head, center, frame.duck));
        if (frame.dodged !== oldScore) {
          for (let reward = oldScore; reward < frame.dodged; reward++) sounds.reward();
          setScore(frame.dodged);
          setBest(value => Math.max(value, frame.dodged));
        }
        if (frame.crashed) {
          sounds.crash();
          modeRef.current = 'crashed';
          setMode('crashed');
        }
      }
      sounds.follow(Boolean(moving) && !frame.crashed);
      // Redraw occasionally when idle so asynchronously loaded scenery still appears.
      if (moving || now - lastRender >= 90) {
        scene.render(frame);
        node!.dataset.head = frame.headX.toFixed(3);
        node!.dataset.duck = frame.duck.toFixed(3);
        node!.dataset.distance = frame.distance.toFixed(3);
        lastRender = now;
      }
      animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(animation); scene.dispose(); sounds.close(); };
  }, [pose, sounds]);

  function begin() {
    if (!pose.current || sceneError) return;
    sounds.start();
    neutral.current = pose.current;
    run.current = newRun();
    setScore(0);
    modeRef.current = 'running';
    setMode('running');
  }

  const tracked = camera.status === 'tracked';
  const paused = mode === 'running' && !tracked;
  const cameraOn = tracked || camera.status === 'searching';
  const cameraActive = cameraOn || camera.status === 'loading';
  const statusText = camera.status === 'loading' ? '正在启动动作追踪…' : tracked ? '已识别头部和双肩。请坐正、头回到中间再开始。' : camera.status === 'searching' ? '请让头部和双肩进入镜头' : camera.message;

  return (
    <section className="giraffe-run" aria-label="长颈鹿森林跑" style={{ '--forest-ui-bg': `url(${publicAsset('gesture-giraffe-run/ui/cartoon-forest-ui.png')})` } as React.CSSProperties}>
      <div className="giraffe-scene" ref={host} aria-hidden="true" />
      <div className="giraffe-vignette" aria-hidden="true" />
      <header className="giraffe-hud">
        <GameBack />
        <div className="giraffe-score" aria-label="计分板">
          <div><span>躲过</span><strong data-testid="giraffe-score">{scoreText(score)}</strong></div>
          <div><span>本次最高</span><strong>{scoreText(best)}</strong></div>
        </div>
      </header>
      <aside className="giraffe-preview" aria-label="摄像头预览">
        <div className="giraffe-preview-feed">
          <canvas ref={camera.preview} aria-hidden="true" />
          <span aria-hidden="true" className="giraffe-preview-guides" />
        </div>
        <small>{tracked ? '头部和双肩已就绪' : cameraOn ? '请让头部和双肩进入画面' : camera.status === 'loading' ? '正在启动…' : '摄像头未开启'}</small>
        <details className="giraffe-emoji-picker" onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }} onKeyDown={event => {
          if (event.key !== 'Escape' || !event.currentTarget.open) return;
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }}>
          <summary role="button" aria-label="选择 Emoji">{emoji} <span aria-hidden="true">▾</span></summary>
          <div className="giraffe-emoji-grid" role="group" aria-label="Emoji 选项">
            {emojis.map(([glyph, label]) => <button key={glyph} type="button" aria-label={label}
              aria-pressed={emoji === glyph} onClick={event => {
                camera.emoji.current = glyph;
                setEmoji(glyph);
                const picker = event.currentTarget.closest('details')!;
                picker.open = false;
                picker.querySelector('summary')?.focus();
              }}>{glyph}</button>)}
          </div>
        </details>
      </aside>
      <div className={`giraffe-center${mode === 'running' && !paused ? ' giraffe-playing' : ''}${mode === 'crashed' ? ' giraffe-result-center' : ''}`}>
        <div className={`giraffe-panel${paused ? ' giraffe-pause' : ''}`}>
          {mode !== 'running' && <>
            <div className="giraffe-kicker"><span /> FOREST RUN <span /></div>
            {mode === 'idle' ? <h1>长颈鹿森林跑</h1> : <>
              <div className="giraffe-result-kicker">本次奔跑结束</div>
              <h2>撞到障碍了！</h2>
              <div className="giraffe-result-score" aria-label={`本次躲避 ${score}`}>
                <span>本次躲避</span><strong>{scoreText(score)}</strong><em>个障碍</em>
              </div>
              <div className="giraffe-result-meta"><span>本次最高 <b>{scoreText(best)}</b></span><span>继续练习，跑得更远</span></div>
            </>}
            {mode === 'idle' && <p>遇到侧边树枝，向空的一侧摆头。遇到带 ↓ 标记的横木，把头向双肩之间缩。</p>}
          </>}
          {paused && <><h2>奔跑已暂停</h2><p role="status">{statusText || '让头部和双肩回到镜头，游戏会自动继续。'}</p></>}
          <div className="giraffe-actions">
            <button type="button" className="giraffe-secondary" disabled={sceneError && !cameraActive}
              onClick={() => {
                if (cameraActive) { sounds.silence(); camera.stop(); }
                else { void sounds.unlock(); void camera.start(); }
              }}>
              {cameraActive ? '关闭摄像头' : '开启摄像头'}
            </button>
            {mode !== 'running' && <button type="button" className="giraffe-primary" disabled={!tracked || sceneError} onClick={begin}>{mode === 'idle' ? '开始奔跑' : '再跑一次'}</button>}
          </div>
          {mode !== 'running' && <div className="giraffe-status" role="status">{sceneError ? '3D 场景无法启动，请使用支持 WebGL 的浏览器。' : statusText || '正对镜头，头回到中间后点击开始。'}</div>}
        </div>
      </div>
      <footer className="giraffe-footer">
        <span><i data-tracked={tracked} />{tracked ? '头部跟随已就绪' : '头部跟随未就绪'}</span>
        {mode === 'idle' && <span className="giraffe-private">预览遮脸，仅在本机处理</span>}
      </footer>
    </section>
  );
}
