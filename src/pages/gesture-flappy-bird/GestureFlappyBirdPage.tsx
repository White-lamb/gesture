import { useEffect, useRef, useState } from 'react';
import { GameBack } from '../../app/GameBack';
import { publicAsset } from '../../app/publicAssets';
import { BIRD_X, HEIGHT, PIPE_WIDTH, WIDTH, createDashGesture, createGame, palmToHeight, stepGame } from './rules';
import { usePalmCamera } from './usePalmCamera';
import { EmojiPicker } from './EmojiPicker';
import { createFlightSounds } from './sounds';
import './GestureFlappyBirdPage.css';

const bestKey = 'gesture-flappy-bird-best';
type Phase = 'ready' | 'playing' | 'paused' | 'ended';

export function GestureFlappyBirdPage() {
  const camera = usePalmCamera();
  const [emoji, setEmoji] = useState('🙂');
  const [sounds] = useState(createFlightSounds);
  useEffect(() => () => sounds.close(), [sounds]);
  const [phase, setPhase] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  const [needsRelease, setNeedsRelease] = useState(false);
  const [game, setGame] = useState(createGame());
  const gameRef = useRef(game);
  const [best, setBest] = useState(() => {
    try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; }
  });
  const latest = camera.latest;

  useEffect(() => {
    let frame = 0;
    let last = 0;
    let holdSince: number | null = null;
    let consumed = false;
    const detectDash = createDashGesture();
    function tick(now: number) {
      const dt = Math.min(.034, (now - (last || now)) / 1000);
      last = now;
      const currentSample = latest.current;
      const sample = currentSample && now - currentSample.time <= 240 ? currentSample : null;
      const dash = detectDash(phaseRef.current === 'playing' ? sample : null);
      if (sample && !sample.ok && consumed) {
        consumed = false;
        setNeedsRelease(false);
      }
      if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
        if (!sample) {
          if (phaseRef.current !== 'paused') {
            sounds.stopMusic();
            setPhase(phaseRef.current = 'paused');
          }
        } else {
          if (phaseRef.current !== 'playing') {
            sounds.startMusic();
            setPhase(phaseRef.current = 'playing');
          }
          const current = gameRef.current;
          const hit = stepGame(current, dt, sample.palm.y, dash);
          setGame({ ...current, pipes: current.pipes.map(pipe => ({ ...pipe })) });
          if (hit) {
            sounds.stopMusic(true);
            sounds.play('hit');
            sounds.play('die', .18);
            setPhase(phaseRef.current = 'ended');
            setBest(previous => {
              const next = Math.max(previous, current.score);
              try { localStorage.setItem(bestKey, String(next)); } catch { /* storage may be disabled */ }
              return next;
            });
          }
        }
      } else if ((phaseRef.current === 'ready' || phaseRef.current === 'ended') && sample?.ok && !consumed) {
        holdSince ??= sample.time;
        if (sample.time - holdSince >= 250) {
          consumed = true;
          setNeedsRelease(true);
          holdSince = null;
          const next = createGame(palmToHeight(sample.palm.y));
          sounds.startMusic();
          sounds.play('wing');
          gameRef.current = next;
          setGame(next);
          setPhase(phaseRef.current = 'playing');
        }
      } else {
        holdSince = null;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [latest, sounds]);

  const cameraActive = camera.status === 'on' || camera.status === 'loading';
  return <main className="flappy-page" aria-label="笨鸟先飞">
    <header className="flappy-header">
      <GameBack />
      <span>手势街机 <b>01</b></span>
    </header>
    <div className="flappy-layout">
      <div className="flappy-stage">
        <FlightScene game={game} />
        <div className="flappy-score" aria-label="得分与最高分">
          <div>得分 <strong>{game.score}</strong></div><div>最高 <strong>{Math.max(best, game.score)}</strong></div>
        </div>
        {phase !== 'playing' && <div className="flappy-overlay">
          <div className="flappy-card">
            <span className="flappy-kicker">{phase === 'paused' ? 'TRACKING LOST' : phase === 'ended' ? 'FLIGHT OVER' : 'PALM FLIGHT'}</span>
            <h1>{phase === 'paused' ? '飞行已暂停' : phase === 'ended' ? '撞到水管了！' : '笨鸟先飞'}</h1>
            <p>{phase === 'paused' ? '让右手重新入镜，游戏会自动继续。' : phase === 'ended' ? `这次穿过了 ${game.score} 组水管。` : '抬高右手就上升，放低就下降。穿过水管之间的空隙，飞得越远越好。'}</p>
            {phase === 'ended' && <p>{needsRelease ? '松开右手，再比 OK 重试。' : '右手比 OK 再飞一次。'}</p>}
            {phase === 'ready' && <p>开启摄像头后，右手比 OK 开始飞行。</p>}
          </div>
        </div>}
      </div>
      <aside className="flappy-camera">
        <h2>右手控制</h2>
        <div className="flappy-legend" aria-label="障碍物图例">
          <span><i className="legend-dot legend-dot--normal" />普通</span>
          <span><i className="legend-dot legend-dot--single" />单次</span>
          <span><i className="legend-dot legend-dot--cycle" />循环</span>
        </div>
        <div className="flappy-preview">
          <video ref={camera.video} muted playsInline autoPlay hidden />
          <canvas ref={camera.preview} width={320} height={240} aria-label="Emoji 遮脸摄像头预览" />
          {camera.status !== 'on' && <span>{camera.status === 'loading' ? '正在启动…' : '摄像头未开启'}</span>}
          {camera.palm && <i aria-hidden="true" style={{ left: `${(1 - camera.palm.x) * 100}%`, top: `${camera.palm.y * 100}%` }} />}
        </div>
        <p className="flappy-tracking" role="status">{camera.error || (camera.status !== 'on' ? '开启摄像头后才能飞行' : phase === 'playing' || phase === 'paused' ? camera.palm ? '已识别右手' : '请将右手放进画面' : '请用右手比 OK 手势')}</p>
        <EmojiPicker value={emoji} onChange={glyph => { camera.emoji.current = glyph; setEmoji(glyph); }} />
        <button type="button" onClick={() => {
          if (cameraActive) { camera.stop(); sounds.close(); }
          else { sounds.unlock(); void camera.start(); }
        }}>{cameraActive ? '关闭摄像头' : '开启摄像头'}</button>
        <p className="flappy-tip">右手比 OK 开飞，上下移动控高，张手后握拳可冲刺。视频仅在本机处理。</p>
      </aside>
    </div>
  </main>;
}

function FlightScene({ game }: { game: ReturnType<typeof createGame> }) {
  const dashing = game.elapsed < game.dashUntil;
  return <svg className="flappy-scene" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} data-dashing={dashing} data-speed={game.speed.toFixed(2)} data-spacing={game.spacing.toFixed(2)} aria-hidden="true">
    <defs>
      <linearGradient id="flappy-sky" x2="0" y2="1"><stop stopColor="#7ed9f2"/><stop offset="1" stopColor="#cef5e2"/></linearGradient>
      <linearGradient id="flappy-pipe"><stop stopColor="#a7de55"/><stop offset=".25" stopColor="#8fd242"/><stop offset="1" stopColor="#369741"/></linearGradient>
      <pattern id="flappy-grass" width="24" height="18" patternUnits="userSpaceOnUse"><path d="M-12 18 6 0m0 18L24 0m6 18L48 0" stroke="#a9d755" strokeWidth="9"/></pattern>
    </defs>
    <rect width={WIDTH} height={HEIGHT} fill="url(#flappy-sky)" />
    <image href={publicAsset('gesture-flappy-bird/cartoon-sky.png')} x="0" y="0" width={WIDTH} height={HEIGHT} preserveAspectRatio="xMidYMid slice" opacity=".62" />
    <circle cx="378" cy="103" r="56" fill="#fff5b9" opacity=".88" />
    <g fill="#fffdf1" opacity=".72" transform={`translate(${-game.distance * .12 % WIDTH} 0)`}>
      {[0, WIDTH].map(x => <g key={x} transform={`translate(${x} 0)`}><path d="M27 133a15 15 0 0 1 17-15 24 24 0 0 1 45-1 12 12 0 0 1 14 16Zm183 65a12 12 0 0 1 14-14 23 23 0 0 1 42-1 13 13 0 0 1 17 15Z"/></g>)}
    </g>
    <path d="M0 444Q63 376 120 444Q178 333 260 445Q347 365 480 449V560H0Z" fill="#a1e0ad" />
    <path d="M0 492Q102 402 218 502Q306 413 480 481V560H0Z" fill="#72c698" />
    {game.pipes.map(pipe => <g key={pipe.id} data-testid="flappy-pipe" data-kind={pipe.kind} className={`flappy-pipe flappy-pipe--${pipe.kind}`} transform={`translate(${pipe.x} 0)`} fill="url(#flappy-pipe)" stroke="#205940" strokeWidth="3">
      <rect x="4" y="-8" width={PIPE_WIDTH - 8} height={pipe.top + 8} />
      <rect y={pipe.top - 18} width={PIPE_WIDTH} height="18" rx="2" />
      <rect x="4" y={pipe.bottom} width={PIPE_WIDTH - 8} height={HEIGHT - pipe.bottom + 24} />
      <rect y={pipe.bottom} width={PIPE_WIDTH} height="18" rx="2" />
    </g>)}
    <rect y="546" width={WIDTH} height="14" fill="#7cb749" />
    <rect y="546" width={WIDTH} height="14" fill="url(#flappy-grass)" />
    {dashing && <g data-testid="flappy-dash-trail" className="flappy-dash-trail" strokeLinecap="round" strokeLinejoin="round">
      <path className="flappy-dash-line flappy-dash-line--upper" d={`M${BIRD_X - 66} ${game.y - 16}h38`} fill="none" stroke="#fff3a1" strokeWidth="2" />
      <path className="flappy-dash-line flappy-dash-line--middle" d={`M${BIRD_X - 82} ${game.y}h54`} fill="none" stroke="#ffad32" strokeWidth="5" />
      <path className="flappy-dash-line flappy-dash-line--lower" d={`M${BIRD_X - 58} ${game.y + 16}h32`} fill="none" stroke="#fff3a1" strokeWidth="2" />
    </g>}
    <g data-testid="flappy-bird" data-y={game.y} transform={`translate(${BIRD_X} ${game.y}) rotate(${game.tilt})`} stroke="#443326" strokeWidth="2.5" strokeLinejoin="round">
      <ellipse rx="17" ry="14" fill="#ffd156" />
      <ellipse cx="-9" cy="4" rx="9" ry="6" fill="#fff0a2" />
      <ellipse cx="7" cy="-5" rx="8" ry="8.5" fill="#fffdf1" />
      <circle cx="10" cy="-5" r="2.5" fill="#443326" stroke="none" />
      <path d="M9 3h11a3 3 0 0 1 0 6H9a3 3 0 0 1 0-6Z" fill="#ff8750" />
    </g>
  </svg>;
}
