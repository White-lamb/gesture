import type { HandLandmarkerResult } from '../../services/handLandmarkerService';

export const WIDTH = 480;
export const HEIGHT = 560;
export const BIRD_X = 112;
export const RADIUS = 15;
export const PIPE_WIDTH = 62;
export const INITIAL_SPEED = 146;
export const INITIAL_SPACING = 253;
export const MIN_SPACING = 202;
// The minimum still leaves a full reaction window at the maximum scroll speed.
export const MIN_PIPE_SPACING = 145;
const SINGLE_SIDE_TRAVEL = 52;
const DOUBLE_SIDE_TRAVEL = 36;
const MIN_MOVING_GAP = 78;
const SPAWN_X = WIDTH + 16;
const DASH_DURATION = .32;
const DASH_COOLDOWN = .9;
const DASH_SPEED_BONUS = 180;
export type ObstacleKind = 'normal' | 'single-upper' | 'single-lower' | 'single-both' | 'cycle-upper' | 'cycle-lower' | 'cycle-both';
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function rightPalm(result: HandLandmarkerResult) {
  const index = result.handedness.findIndex(([side]) => side?.categoryName === 'Right' && side.score >= 0.55);
  const hand = result.landmarks[index];
  if (!hand || hand.length !== 21) return null;
  const palm = [0, 5, 9, 13, 17].map(i => hand[i]);
  const x = palm.reduce((sum, point) => sum + point.x, 0) / palm.length;
  const y = palm.reduce((sum, point) => sum + point.y, 0) / palm.length;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

export function rightHandOk(result: HandLandmarkerResult) {
  const index = result.handedness.findIndex(([side]) => side?.categoryName === 'Right' && side.score >= 0.55);
  const hand = result.landmarks[index];
  if (!hand || hand.length !== 21) return false;
  const distance = (a: number, b: number) => Math.hypot(hand[a].x - hand[b].x, hand[a].y - hand[b].y);
  const pinch = distance(4, 8) < 0.095;
  const extended = [12, 16, 20].every(tip => distance(0, tip) > distance(0, tip - 3) * 1.12);
  return distance(0, 9) > 0.06 && pinch && extended;
}

export function rightHandPose(result: HandLandmarkerResult, aspect: number) {
  const index = result.handedness.findIndex(([side]) => side?.categoryName === 'Right' && side.score >= 0.55);
  const hand = result.landmarks[index];
  if (hand?.length !== 21) return 'other';
  const distance = (a: number, b: number) => Math.hypot((hand[a].x - hand[b].x) * aspect, hand[a].y - hand[b].y);
  if (!(distance(0, 9) > .035)) return 'other';
  const fingers = [5, 9, 13, 17].map(mcp => {
    const straightness = distance(mcp, mcp + 3) / (distance(mcp, mcp + 1) + distance(mcp + 1, mcp + 2) + distance(mcp + 2, mcp + 3));
    if (straightness > .82 && distance(0, mcp + 3) > distance(0, mcp + 1) * 1.12) return 'open';
    if (straightness < .70 && distance(0, mcp + 3) < distance(0, mcp + 1)) return 'fist';
    return 'other';
  });
  return fingers.every(pose => pose === 'open') ? 'open' : fingers.every(pose => pose === 'fist') ? 'fist' : 'other';
}

export function createDashGesture() {
  let lastTime = -Infinity;
  let lastOpen = -Infinity;
  let openSince = Infinity;
  let fistSince = Infinity;
  return (sample: { time: number; pose: ReturnType<typeof rightHandPose> } | null) => {
    if (!sample || sample.time - lastTime > 240) {
      lastOpen = -Infinity;
      openSince = fistSince = Infinity;
    }
    if (!sample || sample.time === lastTime) return false;
    lastTime = sample.time;
    if (sample.pose === 'open') {
      openSince = Math.min(openSince, sample.time);
      if (sample.time - openSince >= 45) lastOpen = sample.time;
    } else openSince = Infinity;
    if (sample.pose !== 'fist') {
      fistSince = Infinity;
      return false;
    }
    fistSince = Math.min(fistSince, sample.time);
    if (sample.time - lastOpen > 500 || sample.time - fistSince < 45) return false;
    lastOpen = -Infinity;
    return true;
  };
}

export function palmToHeight(y: number) {
  return RADIUS + clamp((y - .16) / .68, 0, 1) * (HEIGHT - RADIUS * 2);
}

function chooseObstacleKind(): ObstacleKind {
  // Requested refresh ratio: normal : one-shot : cycling = 7 : 1.5 : 1.5.
  const roll = Math.random() * 10;
  if (roll < 7) return 'normal';
  if (roll < 8.5) return ['single-upper', 'single-lower', 'single-both'][Math.floor(Math.random() * 3)] as ObstacleKind;
  return ['cycle-upper', 'cycle-lower', 'cycle-both'][Math.floor(Math.random() * 3)] as ObstacleKind;
}

function createPipe(id: number, x: number, previousCenter: number) {
  const center = clamp(previousCenter + (Math.random() * 2 - 1) * 104, 132, HEIGHT - 132);
  const gap = Math.max(150, 198 - id * 2);
  return {
    id, x, center, top: center - gap / 2, bottom: center + gap / 2,
    baseTop: center - gap / 2, baseBottom: center + gap / 2,
    scored: false, kind: id < 2 ? 'normal' as const : chooseObstacleKind(),
    triggered: false, obstacleTime: 0,
  };
}

export function randomPipeSpacing(maxSpacing: number) {
  const max = Math.max(MIN_PIPE_SPACING, maxSpacing);
  return MIN_PIPE_SPACING + Math.random() * (max - MIN_PIPE_SPACING);
}

function updateObstacle(pipe: ReturnType<typeof createPipe>, dt: number) {
  if (pipe.kind === 'normal') return;
  const cycles = pipe.kind.startsWith('cycle');
  if (!cycles && !pipe.triggered) {
    if (pipe.x > BIRD_X + 155) return;
    pipe.triggered = true;
  }
  pipe.obstacleTime += dt;
  const both = pipe.kind.endsWith('both');
  const availableTravel = Math.max(0, pipe.baseBottom - pipe.baseTop - MIN_MOVING_GAP);
  const amplitude = both ? Math.min(DOUBLE_SIDE_TRAVEL, availableTravel / 2) : Math.min(SINGLE_SIDE_TRAVEL, availableTravel);
  const progress = cycles ? (1 - Math.cos(pipe.obstacleTime * Math.PI * 2 / 1.5)) / 2 : Math.min(1, pipe.obstacleTime / .45);
  const travel = amplitude * progress;
  pipe.top = pipe.baseTop + (both || pipe.kind.endsWith('upper') ? travel : 0);
  pipe.bottom = pipe.baseBottom - (both || pipe.kind.endsWith('lower') ? travel : 0);
}

export function difficultyAt(elapsed: number) {
  // Difficulty is tied to time in the air, not score: every second is a little faster
  // and brings the next pipe closer, with a readable upper/lower bound.
  return {
    speed: Math.min(222, INITIAL_SPEED + elapsed * 1.3),
    spacing: Math.max(MIN_SPACING, INITIAL_SPACING - elapsed * 0.85),
  };
}

export function createGame(y = HEIGHT / 2) {
  const first = createPipe(0, WIDTH + 48, HEIGHT / 2);
  return { y, tilt: 0, score: 0, elapsed: 0, distance: 0, speed: INITIAL_SPEED, spacing: INITIAL_SPACING, dashUntil: 0, nextDashAt: 0, pipes: [first, createPipe(1, first.x + INITIAL_SPACING, first.center)] };
}

export function stepGame(game: ReturnType<typeof createGame>, dt: number, palmY: number, dash = false) {
  if (dash && game.elapsed >= game.nextDashAt) {
    game.dashUntil = game.elapsed + DASH_DURATION;
    game.nextDashAt = game.elapsed + DASH_COOLDOWN;
  }
  const boostedTime = clamp(game.dashUntil - game.elapsed, 0, dt);
  game.elapsed += dt;
  Object.assign(game, difficultyAt(game.elapsed));
  const oldY = game.y;
  game.y += (palmToHeight(palmY) - game.y) * (1 - Math.exp(-dt * 18));
  game.tilt = clamp((game.y - oldY) * 2.6, -23, 28);
  const delta = game.speed * dt + DASH_SPEED_BONUS * boostedTime;
  game.distance += delta;
  for (const pipe of game.pipes) {
    pipe.x -= delta;
    updateObstacle(pipe, dt);
    if (pipe.x < BIRD_X + RADIUS && pipe.x + PIPE_WIDTH > BIRD_X - RADIUS &&
        (game.y - RADIUS < pipe.top || game.y + RADIUS > pipe.bottom)) return true;
    if (!pipe.scored && pipe.x + PIPE_WIDTH <= BIRD_X - RADIUS) {
      pipe.scored = true;
      game.score++;
    }
  }
  const last = game.pipes[game.pipes.length - 1];
  const nextX = last.x + randomPipeSpacing(game.spacing);
  // Refill based on the trailing pipe, not when the leading pipe leaves the screen.
  if (nextX <= SPAWN_X) game.pipes.push(createPipe(last.id + 1, Math.max(WIDTH + 2, nextX), last.center));
  while (game.pipes[0].x + PIPE_WIDTH < -2) game.pipes.shift();
  return false;
}
