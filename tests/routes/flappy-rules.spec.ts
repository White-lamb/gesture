import { expect, test } from '@playwright/test';
import { BIRD_X, MIN_PIPE_SPACING, RADIUS, WIDTH, createDashGesture, createGame, difficultyAt, randomPipeSpacing, stepGame, type ObstacleKind } from '../../src/pages/gesture-flappy-bird/rules';

test('pipe spacing is randomized between the minimum and current maximum', () => {
  const originalRandom = Math.random;
  try {
    Math.random = () => 0;
    expect(randomPipeSpacing(253)).toBe(MIN_PIPE_SPACING);
    Math.random = () => 1;
    expect(randomPipeSpacing(253)).toBe(253);
    Math.random = () => .42;
    expect(randomPipeSpacing(253)).toBeGreaterThan(MIN_PIPE_SPACING);
    expect(randomPipeSpacing(253)).toBeLessThan(253);
  } finally {
    Math.random = originalRandom;
  }
});

test('dash requires an open hand followed by a fist and resets on tracking loss', () => {
  const gesture = createDashGesture();
  expect(gesture({ time: 0, pose: 'fist' })).toBe(false);
  expect(gesture({ time: 60, pose: 'fist' })).toBe(false);
  gesture({ time: 100, pose: 'open' });
  gesture({ time: 160, pose: 'open' });
  gesture(null);
  gesture({ time: 200, pose: 'fist' });
  expect(gesture({ time: 260, pose: 'fist' })).toBe(false);
  gesture({ time: 300, pose: 'open' });
  gesture({ time: 360, pose: 'open' });
  expect(gesture({ time: 400, pose: 'fist' })).toBe(false);
  expect(gesture({ time: 460, pose: 'fist' })).toBe(true);
  for (let time = 520; time < 1600; time += 60) expect(gesture({ time, pose: 'fist' })).toBe(false);
});

test('dash adds a bounded burst of forward travel without bypassing collisions', () => {
  const game = createGame();
  const normal = createGame();
  for (let frame = 0; frame < 40; frame++) {
    const dash = frame === 0 || frame === 24; // Second attempt is inside cooldown.
    stepGame(game, .016, .5, dash);
    stepGame(normal, .016, .5);
  }
  expect(game.distance - normal.distance).toBeCloseTo(57.6);
  const collision = createGame();
  const pipe = collision.pipes[0];
  pipe.x = BIRD_X + RADIUS + 4;
  pipe.top = 310;
  expect(stepGame(collision, .016, .5, true)).toBe(true);
});

test('new pipes enter from beyond the right edge within the randomized spacing range', () => {
  const game = createGame();
  game.elapsed = 60;
  game.pipes[1].x = WIDTH + 16 - difficultyAt(game.elapsed).spacing + 1;
  const spawned = (() => {
    for (let frame = 0; frame < 350; frame++) {
      stepGame(game, 1 / 60, .5);
      const pipe = game.pipes.find(pipe => pipe.id === 2);
      if (pipe) return pipe;
    }
  })();
  expect(spawned).toBeDefined();
  expect(spawned!.x).toBeGreaterThan(WIDTH);
  const distance = spawned!.x - game.pipes.find(pipe => pipe.id === 1)!.x;
  expect(distance).toBeGreaterThanOrEqual(MIN_PIPE_SPACING);
  expect(distance).toBeLessThanOrEqual(game.spacing);
});

for (const mode of ['single', 'cycle'] as const) {
  for (const sides of ['upper', 'lower', 'both'] as const) {
    test(`${mode}-${sides} travels farther while keeping a path open`, () => {
      const game = createGame();
      const pipe = game.pipes[0];
      pipe.kind = `${mode}-${sides}` satisfies ObstacleKind;
      pipe.x = BIRD_X + (mode === 'cycle' ? 330 : 155);
      pipe.top = pipe.baseTop = 205;
      pipe.bottom = pipe.baseBottom = 355;
      let maxTop = 0;
      let maxBottom = 0;
      for (let frame = 0; frame < 45; frame++) {
        expect(stepGame(game, 1 / 60, .5)).toBe(false);
        maxTop = Math.max(maxTop, pipe.top - pipe.baseTop);
        maxBottom = Math.max(maxBottom, pipe.baseBottom - pipe.bottom);
        expect(pipe.bottom - pipe.top).toBeGreaterThanOrEqual(78);
      }
      const amplitude = sides === 'both' ? 36 : 52;
      expect(maxTop).toBeCloseTo(sides === 'lower' ? 0 : amplitude);
      expect(maxBottom).toBeCloseTo(sides === 'upper' ? 0 : amplitude);
    });
  }
}
