import { useEffect, useRef, useState } from 'react';
import { publicAsset } from '../../app/publicAssets';
import { GameBack } from '../../app/GameBack';
import { cameraErrorMessage, openCamera, releaseCamera } from '../../services/camera';
import { loadHandLandmarker, detectVideoHands } from '../../services/handLandmarkerService';
import { isOkGesture } from './okGesture';
import { createGame, stepGame, clamp } from './rules';
import { createScene, characters, type Character } from './scene';
import { createBalanceSounds } from './sounds';
import { previewHeight, previewWidth, useCameraFacePreview } from '../../services/useCameraFacePreview';
import { emojiChoices, type EmojiId } from '../../services/cameraCharacterFace';
import './GestureBalanceGamePage.css';
import './EmojiPicker.css';
import './PortraitLayout.css';

const characterLabels: Record<Character, string> = {
  snowman_A: '围巾雪人',
  snowman_B: '礼帽雪人',
  gingerbread_man: '姜饼人',
};
const storageKey = 'gesture-balance-best';
const OK_HOLD_MS = 220;
const initialHud = { distance: 0, score: 0, danger: 0, speed: 6, ended: '' };
export function GestureBalanceGamePage() {
  const host = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const game = useRef(createGame());
  const playing = useRef(false);
  const hand = useRef<{ lean: number; vertical: boolean | 'drop' }>({ lean: 0, vertical: false });
  const sounds = useRef(createBalanceSounds());
  const stream = useRef<MediaStream | null>(null);
  const cameraGeneration = useRef(0);
  const cameraFrame = useRef(0);
  const [character, setCharacter] = useState<Character>(characters[0]);
  const [emoji, setEmoji] = useState<EmojiId>('smile');
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const facePreview = useCameraFacePreview(emoji, true, true);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'falling' | 'ended'>('ready');
  const [hud, setHud] = useState(initialHud);
  const [best, setBest] = useState(() => { try { return Number(localStorage.getItem(storageKey)) || 0; } catch { return 0; } });
  const [camera, setCamera] = useState('未开启');
  const [count, setCount] = useState(0);
  const [renderError, setRenderError] = useState('');
  function stopCamera(message = '未开启') {
    cameraGeneration.current++;
    cancelAnimationFrame(cameraFrame.current);
    facePreview.stop();
    releaseCamera(stream.current);
    stream.current = null;
    if(video.current) video.current.srcObject = null;
    hand.current = { lean: 0, vertical: false };
    if (playing.current) {
      playing.current = false;
      game.current = createGame();
      setHud(initialHud);
      setPhase('ready');
      sounds.current.music('menu');
    }
    setCount(0);
    setCamera(message);
  }
  async function startCamera() {
    sounds.current.unlock();
    const generation = ++cameraGeneration.current;
    setCamera('正在连接…');
    try {
      const media = await openCamera({ facingMode: 'user', width: 640, height: 480 });
      if (generation !== cameraGeneration.current) { releaseCamera(media); return; }
      stream.current = media;
      const element = video.current!; element.srcObject = media; await element.play();
      if (generation !== cameraGeneration.current) return;
      const track = media.getVideoTracks()[0];
      if (!track || track.readyState !== 'live') { stopCamera('摄像头已断开'); return; }
      track.addEventListener('ended', () => {
        if (generation === cameraGeneration.current) stopCamera('摄像头已断开');
      }, { once: true });
      facePreview.start(element, track);
      const detector = await loadHandLandmarker();
      if(generation !== cameraGeneration.current) return;
      setCamera('已开启');
      let last = 0, previous: {left:number;right:number;time:number} | null = null;
      let okSince: number | null = null;
      let okConsumed = false;
      const detect = (now:number) => {
        if(generation !== cameraGeneration.current) return;
        if(now-last >= 45 && element.readyState >= 2) {
          if (now - last > 200) okSince = null;
          last=now;
          try {
            const result = detectVideoHands(detector, element, now);
            // Keep raw camera coordinates here. Descending x is left-to-right in the mirrored preview.
            const palms = result.landmarks.map(points => ({ x: points[0].x, y: (points[0].y + points[9].y) / 2 }))
              .sort((a, b) => b.x - a.x);
            facePreview.palms.current = { points: palms, time: now };
            setCount(palms.length);
            const ok = result.landmarks.some(isOkGesture);
            if (!ok) okConsumed = false;
            if (!playing.current) {
              previous = null;
              okSince = ok && !okConsumed ? okSince ?? now : null;
              if (okSince !== null && now - okSince >= OK_HOLD_MS && track.readyState === 'live') {
                okConsumed = start();
                okSince = null;
              }
            } else if (playing.current && game.current.fallTime === null && palms.length === 2) {
              const [left,right]=palms;
              hand.current.lean=clamp((right.y-left.y)*4,-1,1);
              if(previous && now-previous.time<250) {
                const seconds = (now - previous.time) / 1000;
                const leftSpeed = (left.y - previous.left) / seconds;
                const rightSpeed = (right.y - previous.right) / seconds;
                if (game.current.height === 0 && leftSpeed < -.65 && rightSpeed < -.65) {
                  hand.current.vertical = true;
                } else if (game.current.height > 0 && leftSpeed > .95 && rightSpeed > .95) {
                  hand.current.vertical = 'drop';
                }
              }
              previous={left:left.y,right:right.y,time:now};
            } else { hand.current.lean=0; previous=null; }
          } catch {
            facePreview.palms.current = null;
            hand.current = { lean: 0, vertical: false };
            previous = null;
            okSince = null;
            setCount(0);
          }
        }
        cameraFrame.current=requestAnimationFrame(detect);
      };
      cameraFrame.current=requestAnimationFrame(detect);
    } catch (error) {
      if (generation === cameraGeneration.current) stopCamera(cameraErrorMessage(error, '连接失败，请重试'));
    }
  }
  useEffect(() => () => {
    cameraGeneration.current++;
    cancelAnimationFrame(cameraFrame.current);
    releaseCamera(stream.current);
    stream.current = null;
  }, []);
  useEffect(()=>{
    if(!host.current)return;
    try { scene.current=createScene(host.current); } catch {setRenderError('当前设备无法启动 3D 场景，请尝试支持 WebGL 的浏览器。');return;}
    let frame=0, last=0, lastHud=0;
    let leanSide = 0;
    const loop=(now:number)=>{
      const dt=Math.min(.05,(now-(last||now))/1000);last=now;
      const g=game.current;
      let updateHud = false;
      if(playing.current){
        const wasFalling = g.fallTime !== null;
        const previousHeight = g.height;
        const previousScore = g.score;
        const previousCleared = g.wallsCleared;
        const dropping = hand.current.vertical === 'drop' && g.height > 0 && g.velocity > -11;
        if (g.distance === 0) leanSide = 0;
        stepGame(g, dt, hand.current.lean, hand.current.vertical);
        hand.current.vertical = false;
        if (previousHeight === 0 && g.height > 0) sounds.current.play('jump');
        if (!g.ended && g.fallTime === null) {
          if (dropping) sounds.current.play('drop');
          if (g.wallsCleared > previousCleared) sounds.current.play('clear');
          const nextSide = Math.abs(g.lean) >= .3 ? Math.sign(g.lean) : Math.abs(g.lean) < .14 ? 0 : leanSide;
          if (nextSide !== 0 && nextSide !== leanSide) sounds.current.play('lean');
          leanSide = nextSide;
        }
        if (g.score > previousScore) sounds.current.play('candy');
        if (!wasFalling && g.fallTime !== null) {
          sounds.current.music(null);
          sounds.current.play('fall');
          setPhase('falling');
          updateHud = true;
        }
        if(g.ended){
          sounds.current.music(null);
          if (g.fallTime === null) sounds.current.play('collision');
          sounds.current.play('end');
          playing.current=false;updateHud=true;setPhase('ended');setBest(old=>{const next=Math.max(old,g.score);try{localStorage.setItem(storageKey,String(next));}catch{}return next;});
        }
      }
      if (updateHud || (playing.current && g.fallTime === null && now-lastHud>90)) {lastHud=now;setHud({distance:g.distance,score:g.score,danger:g.danger,speed:g.speed,ended:g.ended});}
      scene.current?.render(g);frame=requestAnimationFrame(loop);
    };
    frame=requestAnimationFrame(loop);
    return()=>{cancelAnimationFrame(frame);scene.current?.dispose();scene.current=null;sounds.current.close();};
  },[]);
  useEffect(()=>{scene.current?.select(character);},[character]);
  function start() {
    if (!scene.current || playing.current || !stream.current?.getVideoTracks().some(track => track.readyState === 'live')) return false;
    game.current = createGame();
    hand.current.lean = 0;
    hand.current.vertical = false;
    playing.current = true;
    setPhase('playing');
    setHud(initialHud);
    sounds.current.music('run');
    sounds.current.play('start');
    return true;
  }
  const dangerPercent = Math.floor(hud.danger);
  const dangerHue = hud.danger <= 50 ? 155 - 2 * hud.danger : 1.1 * (100 - hud.danger);
  return <main className="balance-page">
    <GameBack />
    <div ref={host} className="balance-stage" aria-label="冬日钢丝跑道" />
    <header className="balance-hud">
      <div><small>距离</small><strong>{Math.floor(hud.distance)} <i>m</i></strong></div>
      <div><small>得分</small><strong>{hud.score}</strong></div>
      <div><small>最高分</small><strong>{Math.max(best,hud.score)}</strong></div>
      <div className="balance-danger">
        <small>失衡危险 {dangerPercent}%</small>
        <div role="progressbar" aria-label="失衡危险" aria-valuenow={dangerPercent} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${hud.danger}%`, backgroundColor: `hsl(${dangerHue} 80% 58%)` }} />
        </div>
      </div>
    </header>
    <aside className="balance-camera">
      <video ref={video} hidden muted playsInline autoPlay disablePictureInPicture disableRemotePlayback />
      <canvas ref={facePreview.canvas} className="balance-camera-preview" width={previewWidth} height={previewHeight} role="img" aria-label="角色摄像头预览" />
      <div>{camera} · 双手 {count}/2</div>
      <div className="balance-camera-status" role="status">{facePreview.message}</div>
      <button className="balance-emoji-toggle" type="button" aria-label="选择摄像头表情"
        aria-expanded={emojiPickerOpen} aria-controls="balance-emoji-options"
        onClick={() => setEmojiPickerOpen(!emojiPickerOpen)}>
        {emojiChoices.find(choice => choice.id === emoji)?.glyph}
      </button>
      <div id="balance-emoji-options" className="balance-emoji-picker" role="group" aria-label="Emoji 表情" data-open={emojiPickerOpen}>
        {emojiChoices.map(choice => (
          <button
            key={choice.id}
            type="button"
            aria-label={choice.label}
            aria-pressed={emoji === choice.id}
            onClick={() => { setEmoji(choice.id); setEmojiPickerOpen(false); }}
          >
            {choice.glyph}
          </button>
        ))}
      </div>
      <button onClick={camera==='已开启'||camera==='正在连接…'?() => stopCamera():startCamera}>{camera==='已开启'||camera==='正在连接…'?'关闭摄像头':'开启摄像头'}</button>
    </aside>
    {(phase === 'ready' || phase === 'ended') && <section className="balance-overlay">
      <div className={`balance-card${phase === 'ended' ? ' balance-results-card' : ''}`}>
        <p className="balance-kicker">❄ WINTER VILLAGE</p>
        <h1>{phase === 'ended' ? '挑战结束' : '钢丝挑战'}</h1>
        {phase === 'ended'
          ? <div className="balance-results-summary">
              <span className="balance-results-label">本次得分</span>
              <strong>{hud.score}</strong>
              <div className="balance-results-meta"><span>{hud.ended}</span><span>{Math.floor(hud.distance)} 米</span></div>
              <p className="balance-best-line">最高分 {Math.max(best, hud.score)}</p>
            </div>
          : <p>走稳钢丝，收集糖果，躲过矮墙。</p>}
        <div className="balance-characters" aria-label="选择角色">
          {characters.map(kind => <button key={kind} aria-pressed={character === kind} onClick={() => setCharacter(kind)}>
            <img className="balance-character-portrait" src={publicAsset(`gesture-balance-game/portraits/${kind}.png`)} alt="" width={256} height={256} />
            {characterLabels[kind]}
          </button>)}
        </div>
        <div className="balance-instructions">
          <p>{camera === '已开启' ? (phase === 'ended' ? '单手比 OK 👌 直接重玩' : '单手比 OK 👌 直接开始') : '开启摄像头后，单手比 OK 👌 直接开始'}</p>
          <p>左手抬高 → 向右倾斜，右手抬高 → 向左倾斜</p>
          <p>双手快速上举 → 跳跃，双手放平恢复平衡</p>
          <p>越过矮墙后，空中双手快速下压 → 提前落地</p>
          <p>矮墙有空位可绕行，整排矮墙必须跳。蓝色悬空墙从下方通过。</p>
        </div>
        {renderError && <p role="alert">{renderError}</p>}
      </div>
    </section>}
  </main>;
}
