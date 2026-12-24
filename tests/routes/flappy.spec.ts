import { expect, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

let server: ViteDevServer;
let home: string;

test.beforeAll(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-routes-test',
    server: { host: '127.0.0.1', port: 0, watch: { ignored: ['**/.evidence/**'] } },
  });
  await server.listen();
  home = server.resolvedUrls!.local[0];
});
test.afterAll(async () => { await server?.close(); });

test('portrait layout floats a proportional preview at the top right without covering the score', async ({ page }) => {
  await page.goto(`${home}gesture-flappy-bird`);
  await expect(page.locator('.flappy-card')).toHaveCSS('background-color', 'rgb(255, 252, 233)');
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    const stage = (await page.locator('.flappy-stage').boundingBox())!;
    const preview = (await page.locator('.flappy-preview').boundingBox())!;
    const score = (await page.getByLabel('得分与最高分').boundingBox())!;
    const cameraToggle = (await page.getByRole('button', { name: '开启摄像头' }).boundingBox())!;
    const heading = (await page.getByRole('heading', { name: '右手控制' }).boundingBox())!;
    const legend = (await page.getByText('普通', { exact: true }).boundingBox())!;
    expect(legend.x).toBeCloseTo(heading.x);
    expect(preview.y - stage.y).toBeGreaterThanOrEqual(0);
    expect(preview.y - stage.y).toBeLessThan(20);
    expect(stage.x + stage.width - preview.x - preview.width).toBeGreaterThanOrEqual(0);
    expect(stage.x + stage.width - preview.x - preview.width).toBeLessThan(20);
    expect(preview.width / preview.height).toBeCloseTo(4 / 3, 1);
    expect(score.x + score.width).toBeLessThanOrEqual(preview.x);
    expect(cameraToggle.y + cameraToggle.height).toBeLessThanOrEqual(viewport.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  }
  await page.getByRole('button', { name: '选择 Emoji' }).click();
  await page.getByRole('button', { name: '墨镜' }).click();
  await expect(page.getByRole('button', { name: '选择 Emoji' })).toContainText('😎');
});

test('home links to the game, which follows only the right palm and supports restart', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const cues: { duration: number; volume: number }[] = [];
    const music: string[] = [];
    Object.assign(window, { cues, music });
    const gains = new WeakMap<AudioNode, GainNode>();
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof GainNode) gains.set(this, args[0]);
      return Reflect.apply(connect, this, args);
    };
    const stop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function (...args: Parameters<typeof stop>) {
      if (this.loop) music.push('stop');
      return stop.apply(this, args);
    };
    const fill = CanvasRenderingContext2D.prototype.fill;
    CanvasRenderingContext2D.prototype.fill = function (...args: unknown[]) {
      if (this.fillStyle === '#ffcf58') Object.assign(window, { drewEmojiBacking: true });
      return Reflect.apply(fill, this, args);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      if (this.loop) music.push('start');
      else if (this.buffer) cues.push({ duration: this.buffer.duration, volume: gains.get(this)?.gain.value ?? 1 });
      return start.apply(this, args);
    };
    Math.random = () => 0.5; // Center the openings so both scoring and collisions are deterministic.
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d')!;
      const stream = canvas.captureStream(30);
      const track = stream.getVideoTracks()[0];
      const tick = setInterval(() => {
        if (track.readyState === 'ended') return clearInterval(tick);
        ctx.fillStyle = '#2468ac';
        ctx.fillRect(0, 0, 320, 240);
      }, 30);
      Object.assign(window, { cameraTrack: track });
      return stream;
    } });
  });
  // Only the model output is synthetic; the page uses the real camera lifecycle and game loop.
  await page.route(/\/handLandmarkerService\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `export const loadHandLandmarker = async () => ({});
      export const detectVideoHands = () => {
        const entries = Object.entries(window.palms || { Left: 0.5 });
        return { landmarks: entries.map(([, y]) => {
          const points = Array.from({ length: 21 }, () => ({ x: 0.3, y, z: 0 }));
          points[0] = { x: 0.3, y, z: 0 };
          points[4] = { x: 0.3, y, z: 0 };
          points[8] = { x: window.releaseOk ? 0.46 : 0.3, y, z: 0 };
          for (const tip of [12, 16, 20]) { points[tip] = { x: 0.3, y: y - 0.2, z: 0 }; points[tip - 3] = { x: 0.3, y: y - 0.1, z: 0 }; }
          points[9] = { x: 0.3, y: y + 0.1, z: 0 };
          if (window.dashPose) {
            for (const [finger, mcp] of [5, 9, 13, 17].entries()) {
              const x = .255 + finger * .03;
              const fist = window.dashPose === 'fist';
              const ys = [y - .10, y - .15, y - (fist ? .13 : .19), y - (fist ? .075 : .22)];
              ys.forEach((value, i) => { points[mcp + i] = { x, y: value, z: 0 }; });
            }
            points[4] = { x: .20, y: y - .04, z: 0 };
          }
          return points;
        }), handedness: entries.map(([categoryName]) => [{ categoryName, score: 0.99 }]) };
      };`,
  }));
  await page.route(/\/faceLandmarkerService\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `export const createFaceLandmarker = async () => ({ close() {}, detectForVideo() {
      const face = window.previewFace;
      if (!face) return { faceLandmarks: [] };
      const points = Array.from({ length: 478 }, (_, i) => ({
        x: face.x + Math.cos(i) * face.size, y: .5 + Math.sin(i) * face.size * 1.4, z: 0,
      }));
      points[33] = { x: face.x - face.size / 2, y: .48 };
      points[263] = { x: face.x + face.size / 2, y: .48 };
      return { faceLandmarks: [points] };
    } });`,
  }));
  await page.goto(home);
  await page.getByRole('link', { name: '笨鸟先飞' }).click();
  await expect(page).toHaveURL(`${home}gesture-flappy-bird`);
  const ready = page.getByRole('heading', { name: '笨鸟先飞' });
  await expect(ready).toBeVisible();
  const picker = page.getByRole('button', { name: '选择 Emoji' });
  await picker.click();
  const choices = page.getByRole('group', { name: 'Emoji 选项' });
  await expect(choices.getByRole('button')).toHaveCount(20);
  expect(await choices.evaluate(node => [getComputedStyle(node).gridTemplateColumns.split(' ').length,
    getComputedStyle(node).gridTemplateRows.split(' ').length])).toEqual([5, 4]);
  await picker.click();
  await page.getByRole('button', { name: '开启摄像头' }).click();
  await expect(page.getByText('请用右手比 OK 手势')).toBeVisible();
  await expect(ready).toBeVisible();
  const preview = page.locator('.flappy-preview canvas');
  const pixel = (x: number, y: number) => preview.evaluate((node: HTMLCanvasElement, [x, y]) =>
    Array.from(node.getContext('2d')!.getImageData(node.width * x, node.height * y, 1, 1).data), [x, y]);
  const blue = [36, 104, 172, 255];
  await expect(page.locator('.flappy-preview video:visible')).toHaveCount(0);
  await expect.poll(() => pixel(.1, .5)).toEqual([0, 0, 0, 0]);
  await page.evaluate(() => Object.assign(window, { previewFace: { x: .3, size: .08 } }));
  await expect.poll(() => pixel(.1, .5)).toEqual(blue);
  await expect.poll(() => pixel(.7, .5)).not.toEqual(blue);
  const previewImage = () => preview.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  const before = await previewImage();
  await picker.click();
  await choices.getByRole('button', { name: '墨镜' }).click();
  await expect(picker).toContainText('😎');
  await expect(choices).toBeHidden();
  await expect.poll(previewImage).not.toBe(before);
  expect(await page.evaluate(() => Reflect.get(window, 'drewEmojiBacking'))).toBeUndefined();
  await expect.poll(() => pixel(.7, .72)).toEqual(blue);
  await page.evaluate(() => Object.assign(window, { previewFace: { x: .3, size: .18 } }));
  await expect.poll(() => pixel(.7, .72)).not.toEqual(blue);
  await page.evaluate(() => Object.assign(window, { previewFace: { x: .6, size: .08 } }));
  await expect.poll(() => pixel(.7, .5)).toEqual(blue);
  await expect.poll(() => pixel(.4, .5)).not.toEqual(blue);
  await page.evaluate(() => Object.assign(window, { previewFace: null }));
  await expect.poll(() => pixel(.1, .5)).toEqual([0, 0, 0, 0]);

  const setPalms = (palms: Record<string, number>) => page.evaluate(value => { Object.assign(window, { palms: value }); }, palms);
  await setPalms({ Left: 0.9, Right: 0.5 });
  await expect(ready).toBeHidden();
  const soundCount = () => page.evaluate(() => new Set(Reflect.get(window, 'cues').map((cue: { duration: number }) => cue.duration)).size);
  const musicEvents = () => page.evaluate(() => Reflect.get(window, 'music'));
  await expect.poll(musicEvents).toEqual(['start']);
  await expect.poll(soundCount).toBeGreaterThanOrEqual(1);
  await expect(page.getByRole('button', { name: '开始飞行' })).toHaveCount(0);
  const scene = page.locator('.flappy-scene');
  const setPose = (dashPose: string | null) => page.evaluate(value => Object.assign(window, { dashPose: value }), dashPose);
  await setPose('fist');
  await page.waitForTimeout(180);
  await expect(scene).not.toHaveAttribute('data-dashing', 'true');
  await setPose('open');
  await page.waitForTimeout(180);
  await setPose('fist');
  await expect(scene).toHaveAttribute('data-dashing', 'true');
  await expect(page.getByTestId('flappy-dash-trail')).toBeVisible();
  await expect(page.getByTestId('flappy-dash-trail').locator('path')).toHaveCount(3);
  await expect(page.getByTestId('flappy-dash-trail').locator('.flappy-dash-line--upper')).toHaveAttribute('stroke-width', '2');
  await expect(page.getByTestId('flappy-dash-trail').locator('.flappy-dash-line--middle')).toHaveAttribute('stroke-width', '5');
  await expect(page.getByTestId('flappy-dash-trail').locator('.flappy-dash-line--lower')).toHaveAttribute('stroke-width', '2');
  await expect(scene).toHaveAttribute('data-dashing', 'false');
  await setPose(null);
  await expect.poll(async () => Number(await scene.getAttribute('data-speed'))).toBeGreaterThanOrEqual(146);
  await expect.poll(async () => Number(await scene.getAttribute('data-spacing'))).toBeLessThanOrEqual(253);
  await expect.poll(async () => Number(await scene.getAttribute('data-speed'))).toBeGreaterThan(146);
  await expect.poll(async () => Number(await scene.getAttribute('data-spacing'))).toBeLessThan(253);
  const bird = page.getByTestId('flappy-bird');
  const height = () => bird.evaluate(node => Number(node.getAttribute('data-y')));
  const center = await height();
  await setPalms({ Left: 0.9, Right: 0.29 });
  await expect.poll(height).toBeLessThan(center - 65);
  await setPalms({ Left: 0.1, Right: 0.7 });
  await expect.poll(height).toBeGreaterThan(center + 65);
  await setPalms({ Left: 0.5 });
  await expect(page.getByText('飞行已暂停')).toBeVisible();
  await expect.poll(musicEvents).toEqual(['start', 'stop']);
  const pipe = page.getByTestId('flappy-pipe').first();
  const pausedX = await pipe.getAttribute('transform');
  await expect.poll(async () => {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    return pipe.getAttribute('transform');
  }).toBe(pausedX);

  await setPalms({ Right: 0.5 });
  await expect(page.getByText('飞行已暂停')).toBeHidden();
  await expect(page.getByLabel('得分与最高分').getByText('得分 1', { exact: true })).toBeVisible({ timeout: 7000 });
  await expect.poll(musicEvents).toEqual(['start', 'stop', 'start']);
  expect(await soundCount()).toBe(1);
  await setPalms({ Right: 0 });
  await expect(page.getByRole('heading', { name: '撞到水管了！' })).toBeVisible({ timeout: 7000 });
  await expect.poll(soundCount).toBe(3); // Takeoff, collision and failure only; scoring is silent.
  await expect.poll(musicEvents).toEqual(['start', 'stop', 'start', 'stop']);
  await expect(page.getByText('松开右手，再比 OK 重试。')).toBeVisible();
  await page.evaluate(() => { Object.assign(window, { releaseOk: true }); });
  await expect(page.getByText('右手比 OK 再飞一次。')).toBeVisible();
  await setPalms({ Right: 0.5 });
  await page.evaluate(() => { Object.assign(window, { releaseOk: false }); });
  await expect(page.getByRole('heading', { name: '撞到水管了！' })).toBeHidden();
  await expect(page.getByLabel('得分与最高分').getByText('得分 0', { exact: true })).toBeVisible();
  await expect(page.getByLabel('得分与最高分').getByText('最高 1', { exact: true })).toBeVisible();
  await expect.poll(async () => (await musicEvents()).slice(0, 5)).toEqual(['start', 'stop', 'start', 'stop', 'start']);
  await page.getByRole('link', { name: '返回合集' }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'cameraTrack').readyState)).toBe('ended');
  expect(errors).toEqual([]);
});
