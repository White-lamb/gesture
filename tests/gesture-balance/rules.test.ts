import { test, expect } from '@playwright/test';
import * as rules from '../../src/pages/gesture-balance-game/rules';
import { isOkGesture } from '../../src/pages/gesture-balance-game/okGesture';
import peace from '../../src/pages/gesture-camera-game/gesture-library/custom-23ace20e-cc79-43f1-af35-79e7f9e12e20.json' with { type: 'json' };
import thumbsUp from '../../src/pages/gesture-camera-game/gesture-library/custom-2fee9ddc-6231-49aa-8918-b9bf53c90de4.json' with { type: 'json' };

const okHand = [
  [.60, .90], [.51, .84], [.46, .78], [.44, .72], [.46, .68],
  [.51, .70], [.48, .61], [.44, .62], [.46, .68],
  [.58, .68], [.58, .54], [.58, .47], [.58, .40],
  [.65, .69], [.66, .56], [.67, .50], [.68, .44],
  [.72, .73], [.74, .62], [.75, .57], [.76, .52],
].map(([x, y]) => ({ x, y, z: 0 }));

test('OK recognizes either hand and rejects a pinch with the other fingers curled', () => {
  expect(isOkGesture(okHand)).toBe(true);
  expect(isOkGesture(okHand.map(point => ({ ...point, x: 1 - point.x })))).toBe(true);
  const pinch = okHand.map((point, i) => [12, 16, 20].includes(i) ? okHand[i - 2] : point);
  expect(isOkGesture(pinch)).toBe(false);
});

test('reversing the hand tilt moves the character across the wire within 50 ms', () => {
  const game = rules.createGame();
  game.lean = .8;
  for (let i = 0; i < 3; i++) rules.stepGame(game, 1 / 60, -.8, false);
  expect(rules.getPlayerPose(game).x).toBeLessThan(-.25);
  for (let i = 0; i < 3; i++) rules.stepGame(game, 1 / 60, .8, false);
  expect(rules.getPlayerPose(game).x).toBeGreaterThan(.25);
});

test('leveling the hands brings the character close to center within 100 ms', () => {
  const game = rules.createGame();
  game.lean = .8;
  for (let i = 0; i < 6; i++) rules.stepGame(game, 1 / 60, 0, false);
  expect(Math.abs(rules.getPlayerPose(game).x)).toBeLessThan(.08);
});

test('a fast drop ends the jump early and allows an immediate second jump', () => {
  const game = rules.createGame();
  const dt = 1 / 60;
  rules.stepGame(game, dt, 0, true);
  for (let i = 0; i < 20; i++) rules.stepGame(game, dt, 0, false);
  const natural = structuredClone(game);
  rules.stepGame(game, dt, 0, 'drop');
  for (let i = 0; i < 10; i++) {
    rules.stepGame(game, dt, 0, false);
    rules.stepGame(natural, dt, 0, false);
  }
  expect(natural.height).toBeGreaterThan(0);
  expect(game.height).toBe(0);
  rules.stepGame(game, dt, 0, true);
  expect(game.height).toBeGreaterThan(0);
});

test('consecutive walls leave time to land and jump again at maximum speed', () => {
  const game = rules.createGame();
  game.distance = 700;
  game.nextRow = 722;
  rules.stepGame(game, 1 / 60, 0, false, () => .6);
  const walls = game.items.filter(item => item.kind === 'wall');
  expect(walls.length).toBeGreaterThan(1);
  for (let i = 1; i < walls.length; i++) {
    expect((walls[i].distance - walls[i - 1].distance - 1.44) / 18.5).toBeGreaterThanOrEqual(1);
  }
});

test('lean increases danger and level recovers', () => {
  const game = rules.createGame();
  for (let i = 0; i < 60; i++) rules.stepGame(game, 1 / 60, 1, false);
  expect(game.danger).toBeGreaterThan(0);
  const danger = game.danger;
  for (let i = 0; i < 60; i++) rules.stepGame(game, 1 / 60, 0, false);
  expect(game.danger).toBeLessThan(danger);
});

test('danger and running speed rise faster in the red under the same lean', () => {
  const low = rules.createGame();
  const high = rules.createGame();
  low.lean = high.lean = .85;
  low.danger = 20;
  high.danger = 80;
  rules.stepGame(low, .05, .85, false);
  rules.stepGame(high, .05, .85, false);
  expect(high.danger - 80).toBeGreaterThan(2 * (low.danger - 20));
  expect(high.speed).toBeGreaterThan(low.speed);
});

test('losing balance sends the player up before dropping off the wire', () => {
  const game = rules.createGame();
  game.danger = 99.9;
  game.lean = -1;
  const launch = rules.getPlayerPose(game);
  rules.stepGame(game, .02, -1, false);
  expect(game.ended).toBe('');
  const frozen = structuredClone(game);
  rules.stepGame(game, .16, 1, true);
  const hop = rules.getPlayerPose(game);
  expect(hop.y).toBeGreaterThan(launch.y + .3);
  rules.stepGame(game, .5, 1, true);
  const drop = rules.getPlayerPose(game);
  expect(drop.y).toBeLessThan(launch.y - 1);
  expect(drop.x).toBeLessThan(launch.x);
  expect(game.ended).toBe('');
  expect(game).toEqual({ ...frozen, fallTime: game.fallTime });
  rules.stepGame(game, .5, 1, true);
  expect(game.ended).toBe('失去平衡');
});

test('a closed camera blocks starting the game', async ({ page }) => {
  await page.goto('/gesture-balance-game');
  await expect(page.getByRole('heading', { name: '钢丝挑战' })).toBeVisible();
  await page.getByRole('button', { name: '姜饼人' }).click();
  await page.keyboard.press('v');
  await expect(page.getByRole('button', { name: '开始挑战' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '钢丝挑战' })).toBeVisible();
  await expect(page.locator('.balance-hud strong').first()).toHaveText('0 m');
});

test('camera gestures start, cause a fall, restart, and chain jumps with a fast drop', async ({ page }) => {
  await page.addInitScript(({ wrong, ok, victory, tilted }) => {
    let landmarks = wrong;
    let tones = 0;
    const loops: { duration: number; stopped: boolean }[] = [];
    const startBuffer = AudioBufferSourceNode.prototype.start;
    const stopBuffer = AudioBufferSourceNode.prototype.stop;
    const records = new WeakMap<AudioBufferSourceNode, typeof loops[number]>();
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop && this.buffer) {
        const record = { duration: this.buffer.duration, stopped: false };
        records.set(this, record);
        loops.push(record);
      }
      return startBuffer.apply(this, args);
    };
    AudioBufferSourceNode.prototype.stop = function (...args) {
      const record = records.get(this);
      if (record) record.stopped = true;
      return stopBuffer.apply(this, args);
    };
    Object.defineProperty(window, 'testLoops', { get: () => loops });
    const createOscillator = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () { tones++; return createOscillator.call(this); };
    Object.defineProperty(window, 'testTones', { get: () => tones });

    window.addEventListener('test-victory', () => { landmarks = victory; });
    window.addEventListener('test-ok', () => { landmarks = ok; });
    window.addEventListener('test-tilt', () => { landmarks = tilted; });
    let detections = 0;
    let jumpSequenceStart = Infinity;
    window.addEventListener('test-chain-jumps', () => { jumpSequenceStart = detections; });
    Object.defineProperty(window, 'testDetectionCount', { get: () => detections });
    Object.defineProperty(window, 'testHandLandmarks', { get: () => {
      const frame = detections++ - jumpSequenceStart;
      if (frame < 0) return landmarks;
      const raised = (frame >= 3 && frame < 7) || frame >= 12;
      return tilted.map(points => points.map(point => ({ ...point, y: raised ? .25 : .65 })));
    } });
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const source = document.createElement('canvas');
        source.width = source.height = 16;
        const context = source.getContext('2d')!;
        const stream = source.captureStream(30);
        const [track] = stream.getVideoTracks();
        const draw = () => {
          if (track.readyState !== 'live') return;
          context.fillRect(0, 0, 16, 16);
          requestAnimationFrame(draw);
        };
        draw();
        return stream;
      },
    });
  }, {
    wrong: thumbsUp.samples[24].hands.map(hand => hand.landmarks),
    victory: peace.samples[24].hands.map(hand => hand.landmarks),
    ok: [okHand],
    tilted: [0, 1].map(side => thumbsUp.samples[24].hands[0].landmarks.map(point => ({ ...point, x: .25 + side * .5, y: .25 + side * .5 }))),
  });
  await page.route(/\/handLandmarkerService\.ts(?:\?|$)/, route => route.fulfill({
    contentType: 'text/javascript',
    body: 'export const loadHandLandmarker = async () => ({}); export const detectVideoHands = () => ({ landmarks: window.testHandLandmarks, handedness: [] });',
  }));
  await page.goto('/gesture-balance-game');
  await page.getByRole('button', { name: '开启摄像头' }).click();
  await expect(page.getByText(/已开启 · 双手 [12]\/2/)).toBeVisible();
  const loops = () => page.evaluate(() => Reflect.get(window, 'testLoops') as { duration: number; stopped: boolean }[]);
  await expect.poll(async () => (await loops()).length).toBe(1);
  await page.waitForFunction(() => Reflect.get(window, 'testDetectionCount') >= 8);
  await expect(page.getByRole('heading', { name: '钢丝挑战' })).toBeVisible();
  await expect(page.locator('.balance-hud strong').first()).toHaveText('0 m');
  await page.evaluate(() => window.dispatchEvent(new Event('test-victory')));
  const detectionsBeforePeace = await page.evaluate(() => Number(Reflect.get(window, 'testDetectionCount')));
  await page.waitForFunction(before => Number(Reflect.get(window, 'testDetectionCount')) >= before + 8, detectionsBeforePeace);
  await expect(page.getByRole('heading', { name: '钢丝挑战' })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('test-ok')));
  await expect(page.getByRole('heading', { name: '钢丝挑战' })).toBeHidden();
  await expect(page.locator('.balance-hud strong').first()).not.toHaveText('0 m');
  await expect.poll(async () => (await loops()).map(loop => loop.stopped)).toEqual([true, false]);
  const [menuMusic, runMusic] = await loops();
  expect(runMusic.duration).not.toBe(menuMusic.duration);
  await expect(page.locator('.balance-touch')).toHaveCount(0);
  await page.waitForFunction(() => Number(Reflect.get(window, 'testTones')) > 0);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(450);
  await page.keyboard.up('ArrowRight');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  await page.evaluate(() => window.dispatchEvent(new Event('test-tilt')));
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  const result = page.getByRole('heading', { name: '挑战结束' });
  await expect(result).toBeHidden();
  const distance = page.locator('.balance-hud strong').first();
  const frozenDistance = await distance.textContent();
  await expect(result).toBeVisible();
  await expect.poll(async () => (await loops()).slice(0, 2).map(loop => loop.stopped)).toEqual([true, true]);
  await expect(page.getByText('失去平衡', { exact: true })).toBeVisible();
  await expect(page.getByText('本次得分', { exact: true })).toBeVisible();
  await expect(page.locator('.balance-results-summary > strong')).toHaveText('0');
  await expect(distance).toHaveText(frozenDistance!);
  await page.evaluate(() => window.dispatchEvent(new Event('test-ok')));
  await expect(result).toBeHidden();
  const tonesAtRestart = await page.evaluate(() => Number(Reflect.get(window, 'testTones')));
  await page.evaluate(() => window.dispatchEvent(new Event('test-chain-jumps')));
  await page.waitForFunction(before => Number(Reflect.get(window, 'testTones')) >= before + 2, tonesAtRestart);
  await page.getByRole('button', { name: '关闭摄像头' }).click();
  await expect(page.getByRole('heading', { name: '钢丝挑战' })).toBeVisible();
  await expect(distance).toHaveText('0 m');
});

test('a cleared wall counts once and a hit wall does not count', () => {
  for (const lane of [0, 1] as const) {
    const game = rules.createGame();
    game.items.push({ id: 1, kind: 'wall', lanes: [lane], distance: 1, reward: false });
    for (let i = 0; i < 12; i++) rules.stepGame(game, .05, 0, false);
    expect(game.wallsCleared).toBe(lane);
    expect(Boolean(game.ended)).toBe(lane === 0);
  }
});

test('every reward is a peppermint and every obstacle is a wall', () => {
  const game = rules.createGame();
  let seed = 42;
  rules.stepGame(game, .05, 0, false, () => (seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32);
  const rewards = game.items.filter(item => item.reward);
  const obstacles = game.items.filter(item => !item.reward);
  expect(new Set(rewards.map(item => item.kind))).toEqual(new Set(['peppermint']));
  expect(obstacles.length).toBeGreaterThan(0);
  expect(obstacles.every(item => item.kind === 'wall' || item.kind === 'air-wall')).toBe(true);
});
