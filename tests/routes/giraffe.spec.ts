import { expect, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { advance, difficulty, newRun } from '../../src/pages/gesture-giraffe-run/rules';
import { followDuck, followHead, readHead } from '../../src/pages/gesture-giraffe-run/headPose';

test('a shallow recognized duck clears the crossbar on the first collision frame', () => {
  const random = () => 0.25;
  const run = newRun(random);
  run.obstacles.shift();
  run.distance = run.obstacles[0].at - 0.75;
  const neutral = { x: 0, height: 0.58 };
  const gesture = { ...neutral, height: 0.47 };
  for (let i = 0; i < 30 && !run.dodged && !run.crashed; i++) {
    advance(run, 1 / 60, 0, random, followDuck(gesture, neutral));
  }
  expect(run.crashed).toBe(false);
  expect(run.dodged).toBe(1);
  expect(run.duck).toBe(1);
  expect(followDuck({ ...neutral, height: 0.51 }, neutral, run.duck)).toBe(1);
  expect(followDuck(neutral, neutral, run.duck)).toBe(0);
});

test('head gestures are relative to shoulders, not the camera frame', () => {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  points[0] = { x: 0.5, y: 0.4, visibility: 1 };
  points[11] = { x: 0.68, y: 0.68, visibility: 1 };
  points[12] = { x: 0.32, y: 0.68, visibility: 1 };
  const center = readHead(points, 1.33)!;
  const moved = readHead(points.map(pt => ({ ...pt, x: pt.x + 0.10, y: pt.y + 0.07 })), 1.33)!;
  expect(followHead(moved, center)).toBeCloseTo(0);
  expect(followDuck(moved, center)).toBe(0);
  points[0].x -= 0.1;
  expect(followHead(readHead(points, 1.33)!, center)).toBe(1.12);
  points[0].y += 0.06;
  expect(followDuck(readHead(points, 1.33)!, center)).toBe(1);
  points[11].visibility = 0.15;
  expect(readHead(points, 1.33)).toBeNull();
});

test('a recognized sideways gesture snaps to the safe position on the collision frame', () => {
  const neutral = { x: 0, height: 0.6 };
  const weak = followHead({ ...neutral, x: -0.08 }, neutral);
  expect(weak).toBe(1.12);
  expect(followHead({ ...neutral, x: -0.35 }, neutral)).toBe(weak);
  expect(followHead({ ...neutral, x: 0.08 }, neutral)).toBe(-1.12);
  const run = newRun(() => 0.25);
  run.distance = run.obstacles[0].at - 0.75;
  advance(run, 1 / 60, weak);
  expect(run.headX).toBe(1.12);
  expect(run.crashed).toBe(false);
  advance(run, 1 / 60, -1.12);
  expect(run.headX).toBe(-1.12);
  const free = newRun(() => 0.25);
  free.headX = 1.12;
  advance(free, 1 / 60, 0);
  expect(free.headX).toBe(0);
});

test('the overhead log requires ducking; lateral dodge alone is not enough', () => {
  const opening = newRun(() => 0.25);
  expect(opening.obstacles[1]).toMatchObject({ kind: 'overhead' });
  for (const duck of [0, 1]) {
    const run = newRun(() => 0.25);
    run.obstacles.shift();
    run.distance = 26;
    for (let i = 0; i < 125 && !run.crashed && !run.dodged; i++) {
      advance(run, 1 / 60, 1.12, () => 0.25, duck);
    }
    expect(run.crashed).toBe(!duck);
    expect(run.dodged).toBe(duck);
  }
});

test('pace and density ramp with play time and also with score, with a recovery floor', () => {
  const start = difficulty(0, 0);
  for (const harder of [difficulty(30, 0), difficulty(0, 10)]) {
    expect(harder.speed).toBeGreaterThan(start.speed);
    expect(harder.gap).toBeLessThan(start.gap);
  }
  const max = difficulty(10000, 10000);
  expect(max.speed).toBe(13);
  expect(max.gap).toBe(12);
  expect((max.gap - 1.4) / max.speed).toBeGreaterThan(0.8);
});

test('direction never flips after the former reversal time', () => {
  const run = newRun(() => 0);
  run.elapsed = 14;
  run.obstacles = [];
  advance(run, 0.05, -1, () => 0, 1);
  expect(run.headX).toBeLessThan(0);
  expect(run.duck).toBe(1);
});

for (const random of [() => 0.25, () => 0.75]) {
  const branchSide = newRun(random).obstacles[0].side;
  test(`branch from ${branchSide} blocks center and same side but leaves the opposite side clear`, () => {
    for (const target of [0, 1.12 * branchSide, -1.12 * branchSide]) {
      const run = newRun(random);
      for (let i = 0; i < 180 && !run.crashed; i++) advance(run, 1 / 60, target, random);
      expect(run.crashed).toBe(target * branchSide >= 0);
      expect(run.dodged).toBe(target * branchSide < 0 ? 1 : 0);
    }
  });
}

test('alternating sides and overhead logs remain passable at minimum spacing and top speed', () => {
  const run = newRun();
  run.elapsed = 60;
  run.dodged = 45;
  run.obstacles = Array.from({ length: 12 }, (_, id) => {
    const at = 17 + 12 * id;
    return id % 3 === 2 ? { id, at, kind: 'overhead', side: 0 } : { id, at, kind: 'branch', side: id % 3 === 0 ? -1 : 1 };
  });
  for (let frame = 0; frame < 1300 && run.dodged < 57 && !run.crashed; frame++) {
    const next = run.obstacles[0];
    advance(run, 1 / 60, -next.side * 1.12, () => 0.5, Number(next.kind === 'overhead'));
  }
  expect(run.crashed).toBe(false);
  expect(run.dodged).toBe(57);
});

let server: ViteDevServer;
let home: string;
test.beforeAll(async () => {
  server = await createServer({ cacheDir: 'node_modules/.vite-routes-test', server: { host: '127.0.0.1', port: 0, watch: { ignored: ['**/.evidence/**'] } } });
  await server.listen();
  home = server.resolvedUrls!.local[0];
});
test.afterAll(async () => { await server?.close(); });

test('the ducked model clears the beam, including its horns and gallop bob', async ({ page }) => {
  await page.goto(home);
  const clearance = await page.evaluate(async base => {
    const { createGiraffe } = await import(`${base}src/pages/gesture-giraffe-run/giraffe.ts`);
    const { overheadClearance } = await import(`${base}src/pages/gesture-giraffe-run/rules.ts`);
    const { Box3 } = await import(`${base}node_modules/three/build/three.module.js`);
    const giraffe = createGiraffe();
    const box = new Box3();
    let top = 0;
    for (const x of [-1.12, 0, 1.12]) {
      for (let i = 0; i < 40; i++) {
        giraffe.pose(i / 10, x, 1);
        top = Math.max(top, box.setFromObject(giraffe.root, true).max.y);
      }
    }
    return overheadClearance - top;
  }, home);
  expect(clearance).toBeGreaterThan(0.2);
});

test('the bundled face and pose models start and correctly reject a blank camera feed', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      const stream = canvas.captureStream(25);
      const track = stream.getVideoTracks()[0];
      const tick = setInterval(() => {
        if (track.readyState === 'ended') return clearInterval(tick);
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }, 40);
      return stream;
    } });
  });
  await page.goto(`${home}gesture-giraffe-run`);
  const toggle = page.getByRole('button', { name: '开启摄像头' });
  const originalButton = await toggle.elementHandle();
  const model = page.waitForResponse(response => response.url().endsWith('/face_landmarker.task'), { timeout: 15000 });
  const pose = page.waitForResponse(response => response.url().endsWith('/pose_landmarker_lite.task'), { timeout: 15000 });
  await page.getByRole('button', { name: '开启摄像头' }).click();
  for (const response of await Promise.all([model, pose])) expect(response.ok()).toBe(true);
  await expect(page.getByText('请让头部和双肩进入镜头')).toBeVisible();
  await expect(page.getByRole('button', { name: '开始奔跑' })).toBeDisabled();
  expect(await page.getByRole('button', { name: '关闭摄像头' }).evaluate((node, original) => node === original, originalButton)).toBe(true);
  await page.getByRole('button', { name: '关闭摄像头' }).click();
  await expect(page.getByRole('button', { name: '开启摄像头' })).toBeEnabled();
});

test('portrait layout keeps the floating preview and touch controls inside the viewport', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ isMobile: true, hasTouch: true, deviceScaleFactor: 2, viewport: { width: 320, height: 568 } });
  try {
    const page = await context.newPage();
    await mockHeadCamera(page, 0.35);
    await page.goto(`${home}gesture-giraffe-run`);
    await expect(page.getByRole('heading', { name: '长颈鹿森林跑' })).toBeVisible();
    const layout = () => page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON();
      return { w: innerWidth, h: innerHeight, scroll: document.documentElement.scrollHeight,
        preview: rect('.giraffe-preview'), back: rect('.game-back'), score: rect('.giraffe-score'),
        panel: rect('.giraffe-panel'), camera: rect('.giraffe-secondary'), picker: rect('.giraffe-emoji-picker summary') };
    });
    const initial = await layout();
    expect(initial.preview.top).toBeLessThanOrEqual(initial.back.top + 2);
    expect(initial.preview.left).toBeGreaterThan(initial.score.right);
    expect(initial.preview.right).toBeLessThan(initial.w);
    expect(initial.preview.bottom).toBeLessThan(initial.panel.top);
    expect(initial.panel.bottom).toBeLessThan(initial.h);
    expect(initial.scroll).toBe(initial.h);
    expect(initial.camera.height).toBeGreaterThanOrEqual(44);
    expect(initial.picker.height).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', { name: '开启摄像头' }).tap();
    await page.evaluate(() => Reflect.set(window, 'head', [0, 0]));
    await page.getByRole('button', { name: '选择 Emoji' }).tap();
    const choices = page.getByRole('group', { name: 'Emoji 选项' });
    const box = (await choices.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(initial.w);
    expect(box.y + box.height).toBeLessThanOrEqual(initial.h);
    await choices.getByRole('button', { name: '墨镜' }).tap();
    await page.getByRole('button', { name: '开始奔跑' }).tap();
    await page.evaluate(() => Reflect.set(window, 'head', [-0.15, 0]));
    await expect.poll(async () => Number(await page.locator('.giraffe-scene').getAttribute('data-head'))).toBe(1.12);
    expect((await layout()).preview).toEqual(initial.preview);
    await page.screenshot({ path: testInfo.outputPath('portrait-running.png') });
    await page.getByRole('button', { name: '关闭摄像头' }).tap();
    await expect(page.getByRole('heading', { name: '奔跑已暂停' })).toBeVisible();
  } finally { await context.close(); }
});

async function mockHeadCamera(page: import('@playwright/test').Page, random: number) {
  await page.addInitScript(value => {
    Math.random = () => value;
    const resume = AudioContext.prototype.resume;
    const close = AudioContext.prototype.close;
    const start = AudioBufferSourceNode.prototype.start;
    const stop = AudioBufferSourceNode.prototype.stop;
    const events: { type: string; duration?: number; loop?: boolean; when?: number; offset?: number; peak?: number }[] = [];
    Reflect.set(window, 'giraffeSounds', events);
    AudioContext.prototype.resume = function () { events.push({ type: 'unlock' }); return resume.call(this); };
    AudioContext.prototype.close = function () { events.push({ type: 'close' }); return close.call(this); };
    AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
      const samples = this.buffer?.getChannelData(0);
      const peak = samples?.reduce((p, sample) => Math.max(p, Math.abs(sample)), 0);
      events.push({ type: 'start', duration: this.buffer?.duration, loop: this.loop, when, offset, peak });
      return start.call(this, when, offset, duration);
    };
    AudioBufferSourceNode.prototype.stop = function (when) {
      if (this.loop) events.push({ type: 'pause' });
      return stop.call(this, when);
    };
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (text === '🙂' || text === '😎') {
        const { a, b, c, d } = this.getTransform();
        Object.assign(window, { previewEmoji: { text, diameter: Math.min(this.measureText(text).actualBoundingBoxLeft + this.measureText(text).actualBoundingBoxRight, this.measureText(text).actualBoundingBoxAscent + this.measureText(text).actualBoundingBoxDescent) * Math.hypot(a, b), x: Math.hypot(a, b), y: Math.hypot(c, d) } });
      }
      fillText.call(this, text, x, y, maxWidth);
    };
    const fill = CanvasRenderingContext2D.prototype.fill;
    CanvasRenderingContext2D.prototype.fill = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      if (this.fillStyle === '#ffcf58') Reflect.set(window, 'drewEmojiBacking', true);
      Reflect.apply(fill, this, args);
    };
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      const stream = canvas.captureStream(30);
      const track = stream.getVideoTracks()[0];
      const tick = setInterval(() => {
        if (track.readyState === 'ended') return clearInterval(tick);
        ctx.fillStyle = '#126840'; ctx.fillRect(0, 0, 300, 150);
        ctx.fillStyle = '#324cf7'; ctx.fillRect(10, 100, 30, 30);
        ctx.fillStyle = '#fd093d'; ctx.fillRect(102, 28, 96, 67);
      }, 30);
      Object.assign(window, { giraffeTrack: track });
      return stream;
    } });
  }, random);
  await page.route(/\/faceLandmarkerService\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `export const createFaceLandmarker = async () => ({ close() {}, detectForVideo() {
      if (window.head === null || window.head === undefined) return { faceLandmarks: [] };
      const [shift, roll, down = 0] = window.head;
      const p = Array.from({length: 478}, (_, i) => ({x: 0.5 + shift + .17 * Math.cos(i), y: 0.4 + down + .23 * Math.sin(i), z: 0}));
      p[33] = { x: 0.41 + shift, y: 0.38 + down - roll, z: 0 }; p[263] = { x: 0.59 + shift, y: 0.38 + down + roll, z: 0 };
      return { faceLandmarks: [p] };
    } });`,
  }));
  await page.route(/\/poseLandmarkerService\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `export const createPoseLandmarker = async () => ({ close() {}, detectForVideo() {
      if (!window.head) return { landmarks: [] };
      const [shift, , down = 0] = window.head;
      const p = [];
      p[0] = {x: 0.5 + shift, y: 0.4 + down, visibility: 1};
      p[11] = {x: 0.68, y: 0.7, visibility: window.missingShoulder ? 0.15 : 1};
      p[12] = {x: 0.32, y: 0.7, visibility: 1};
      return { landmarks: [p] };
    } });`,
  }));
}

test('head-controlled run pauses on tracking loss, scores, collides, resets and releases camera', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await mockHeadCamera(page, 0.35);
  await page.goto(home);
  await page.getByRole('link', { name: '长颈鹿森林跑' }).click({ timeout: 5000 });
  await expect(page).toHaveURL(`${home}gesture-giraffe-run`);
  const start = page.getByRole('button', { name: '开始奔跑' });
  const camera = page.getByRole('button', { name: '开启摄像头' });
  const stage = page.locator('.giraffe-scene');
  const setHead = (head: [number, number, number?] | null) => page.evaluate(value => { Object.assign(window, { head: value }); }, head);
  const measure = (name: string) => async () => Number(await stage.getAttribute(`data-${name}`));
  await expect(start).toBeDisabled();
  await expect(page.getByLabel('摄像头预览')).toBeVisible();
  expect(await camera.evaluate(node => node.nextElementSibling?.textContent)).toBe('开始奔跑');
  const sounds = () => page.evaluate(() => Reflect.get(window, 'giraffeSounds') as { type: string; duration?: number; loop?: boolean; when?: number; offset?: number; peak?: number }[]);
  await camera.click();
  await expect.poll(async () => (await sounds()).map(event => event.type)).toContain('unlock');
  await expect(page.getByText('请让头部和双肩进入镜头')).toBeVisible();
  await expect(start).toBeDisabled();
  await setHead([0, 0]);
  await expect(start).toBeEnabled();
  const canvas = page.getByLabel('摄像头预览').locator('canvas');
  const pixel = (x: number, y: number) => () => canvas.evaluate((node: HTMLCanvasElement, [px, py]) => {
    return [...node.getContext('2d')!.getImageData(node.width * px, node.height * py, 1, 1).data];
  }, [x, y]);
  await expect.poll(() => page.evaluate(() => {
    const scale = Reflect.get(window, 'previewEmoji');
    return scale && Math.abs(scale.x - scale.y) < 1e-6;
  })).toBe(true);
  expect(await page.evaluate(() => Reflect.get(window, 'previewEmoji').diameter)).toBeLessThan(135);
  const rawLeft = await pixel(.08, .76)();
  expect(rawLeft[2]).toBeGreaterThan(rawLeft[1] + 80);
  expect(await canvas.evaluate(node => new DOMMatrix(getComputedStyle(node).transform).a)).toBe(-1);
  const masked = await pixel(.5, .4)();
  expect(masked[1]).toBeGreaterThan(45);
  const sourcePixel = await pixel(.08, .64)();
  expect(sourcePixel[1]).toBeGreaterThan(sourcePixel[0] + 40);
  await page.getByRole('button', { name: '选择 Emoji' }).click();
  const picker = page.getByRole('group', { name: 'Emoji 选项' });
  await expect(picker.getByRole('button')).toHaveCount(20);
  const grid = await picker.getByRole('button').evaluateAll(nodes => ({
    columns: new Set(nodes.map(node => node.getBoundingClientRect().left)).size,
    rows: new Set(nodes.map(node => node.getBoundingClientRect().top)).size,
  }));
  expect(grid).toEqual({ columns: 5, rows: 4 });
  await page.screenshot({ path: testInfo.outputPath('emoji-picker.png') });
  await picker.getByRole('button', { name: '墨镜' }).click();
  await expect(picker).toBeHidden();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'previewEmoji')?.text)).toBe('😎');
  expect(await page.evaluate(() => Boolean(Reflect.get(window, 'drewEmojiBacking')))).toBe(false);
  await page.evaluate(() => Object.assign(window, { missingShoulder: true }));
  await expect(start).toBeDisabled();
  await page.evaluate(() => Object.assign(window, { missingShoulder: false }));
  await start.click();
  await expect.poll(async () => (await sounds()).filter(event => event.type === 'start').map(event => event.loop)).toEqual([false, true]);
  await setHead([0.034, 0]);
  await expect.poll(measure('head')).toBe(-1.12);
  await setHead([-0.034, 0]);
  await expect.poll(measure('head')).toBe(1.12);
  await setHead(null);
  await expect(page.getByText('奔跑已暂停')).toBeVisible();
  await expect.poll(pixel(.5, .4)).toEqual([0, 0, 0, 0]);
  await expect.poll(async () => (await sounds()).filter(event => event.type === 'pause').length).toBe(1);
  const paused = await measure('distance')();
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 220)));
  expect(await measure('distance')()).toBe(paused);
  await setHead([-0.15, 0]);
  await expect(page.getByText('奔跑已暂停')).toBeHidden();
  await expect.poll(async () => (await sounds()).filter(event => event.loop).length).toBe(2);
  expect((await sounds()).filter(event => event.loop)[1].offset).toBeGreaterThan(0);
  await expect(page.getByTestId('giraffe-score')).toHaveText('01', { timeout: 8000 });
  await setHead([0, 0, 0.08]);
  await expect.poll(measure('duck')).toBeGreaterThan(0.86);
  await expect.poll(measure('distance')).toBeGreaterThan(23);
  await page.screenshot({ path: testInfo.outputPath('overhead-approach.png') });
  await expect(page.getByTestId('giraffe-score')).toHaveText('02', { timeout: 8000 });
  await setHead([0, 0]);
  await expect.poll(measure('duck')).toBeLessThan(0.1);
  await expect(page.getByLabel(/本次躲避/).locator('strong')).toHaveText('02');
  await expect(page.getByLabel(/本次躲避/).locator('strong')).toHaveCSS('font-size', /[5-9][0-9]px/);
  await expect(page.getByRole('heading', { name: '撞到障碍了！' })).toBeVisible({ timeout: 8000 });
  await expect.poll(async () => (await sounds()).filter(event => event.type === 'start' && !event.loop).length).toBe(5);
  const cues = (await sounds()).filter(event => event.type === 'start' && !event.loop);
  expect(new Set(cues.map(event => event.duration)).size).toBe(4);
  expect(cues.every(event => event.peak! > .05)).toBe(true);
  expect(cues[2].when! - cues[1].when!).toBeGreaterThan(.15);
  const retry = page.getByRole('button', { name: '再跑一次' });
  await setHead(null);
  await expect(retry).toBeDisabled();
  await setHead([0, 0]);
  await retry.click();
  await expect(page.getByTestId('giraffe-score')).toHaveText('00');
  await page.getByRole('link', { name: '返回合集' }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'giraffeTrack').readyState)).toBe('ended');
  await expect.poll(async () => (await sounds()).some(event => event.type === 'close')).toBe(true);
  expect(errors).toEqual([]);
});
