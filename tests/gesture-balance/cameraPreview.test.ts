import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const preview = (page: Page) => page.getByRole('img', { name: '角色摄像头预览' });
const pixel = (page: Page, x: number, y: number) => preview(page).evaluate((node, [x, y]) => {
  const canvas = node as HTMLCanvasElement;
  return [...canvas.getContext('2d')!.getImageData(x * canvas.width, y * canvas.height, 1, 1).data];
}, [x, y]);

async function mockCamera(page: Page) {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d')!;
    const paint = () => {
      ctx.fillStyle = '#30455a';
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = '#fa1000';
      ctx.fillRect(275, 148, 90, 114);
      ctx.fillStyle = '#27f065';
      ctx.fillRect(50, 310, 100, 100);
      ctx.fillRect(490, 310, 100, 100);
      ctx.fillStyle = '#fcda74';
      ctx.fillRect(50, 310, 100, 16);
    };
    paint();
    setInterval(paint, 30);
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = canvas.captureStream(30);
      Object.assign(window, { previewStream: stream });
      return stream;
    };
    Object.assign(window, { previewMode: 'tracked', previewCloses: 0 });
  });
  await page.route(/\/handLandmarkerService\.ts(?:\?|$)/, route => route.fulfill({
    contentType: 'application/javascript',
    body: 'export const loadHandLandmarker = async () => ({}); export const detectVideoHands = () => ({ landmarks: window.previewHands ?? [] });',
  }));
}

const mockFaceDetector = `
  export const createFacePreviewLandmarker = async () => {
    await new Promise(resolve => window.releasePreview = resolve);
    return {
      close: () => window.previewCloses++,
      detectForVideo() {
        if (window.previewMode === 'error') throw new Error('face frame failed');
        if (window.previewMode === 'lost') return { faceLandmarks: [], faceBlendshapes: [] };
        const points = Array.from({ length: 478 }, () => ({ x: .5, y: .42 }));
        const oval = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
        const expression = window.previewMode === 'expressive';
        const angle = expression ? .24 : 0;
        const scale = expression ? 1.2 : 1;
        const point = (x, y) => ({x: .5 + scale * (x * Math.cos(angle) - y * Math.sin(angle)) / 640, y: .42 + scale * (x * Math.sin(angle) + y * Math.cos(angle)) / 480});
        oval.forEach((index, i) => {
          const theta = i * Math.PI / 18 - Math.PI / 2;
          points[index] = point(65 * Math.cos(theta), 76 * Math.sin(theta));
        });
        points[33] = point(-40, -18);
        points[263] = point(40, -18);
        const categories = Object.entries(expression ? { jawOpen: .9, eyeBlinkLeft: .9, mouthSmileLeft: .8, mouthSmileRight: .8 } : {}).map(([categoryName, score]) => ({categoryName, score}));
        return { faceLandmarks: window.previewMode === 'multiple' ? [points, points] : [points], faceBlendshapes: [{categories}] };
      },
    };
  };
`;

test('masks the face, preserves mirrored hands, and hides camera pixels during loss or failure', async ({ page }) => {
  await mockCamera(page);
  await page.route(/\/facePreviewLandmarker\.ts(?:\?|$)/, route => route.fulfill({
    contentType: 'application/javascript', body: mockFaceDetector,
  }));
  await page.goto('/gesture-balance-game');
  await expect(preview(page)).toBeVisible();
  await page.getByRole('button', { name: '开启摄像头' }).click();
  await expect(page.locator('.balance-camera video')).toBeHidden();
  await expect(page.getByText('正在启用角色面具…')).toBeVisible();
  const privatePixel = await pixel(page, .84, .72);
  await page.evaluate(() => (window as unknown as { releasePreview: () => void }).releasePreview());
  await expect(page.getByText('角色面具已启用')).toBeVisible();
  await expect.poll(() => pixel(page, .84, .72)).toEqual([39, 240, 101, 255]);
  await expect.poll(() => pixel(page, .84, .66)).toEqual([252, 218, 116, 255]);
  await expect.poll(() => pixel(page, .16, .66)).toEqual([39, 240, 101, 255]);
  const leakedPixels = await preview(page).evaluate(node => {
    const canvas = node as HTMLCanvasElement;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] === 250 && data[i + 1] === 16 && data[i + 2] === 0) count++;
    return count;
  });
  expect(leakedPixels).toBe(0);
  for (const [mode, message] of [['lost', '未识别人脸，预览已隐藏'], ['multiple', '未识别人脸，预览已隐藏'], ['error', '角色面具暂不可用，预览已隐藏']]) {
    await page.evaluate(mode => Object.assign(window, { previewMode: mode }), mode);
    await expect(page.getByText(message)).toBeVisible();
    const hiddenPixel = await pixel(page, .84, .72);
    expect(hiddenPixel.every((channel, i) => Math.abs(channel - privatePixel[i]) <= 2)).toBe(true);
    await page.evaluate(() => Object.assign(window, { previewMode: 'tracked' }));
    await expect(page.getByText('角色面具已启用')).toBeVisible();
  }
  await page.getByRole('button', { name: '关闭摄像头' }).click();
  await expect(page.getByText('角色预览已关闭')).toBeVisible();
  expect(await page.evaluate(() => {
    const state = window as unknown as { previewStream: MediaStream; previewCloses: number };
    return [state.previewStream.getVideoTracks()[0].readyState, state.previewCloses];
  })).toEqual(['ended', 1]);
});

test('draws mirrored palm markers and clears them when hand tracking is lost', async ({ page }) => {
  await mockCamera(page);
  await page.route(/\/facePreviewLandmarker\.ts(?:\?|$)/, route => route.fulfill({
    contentType: 'application/javascript', body: mockFaceDetector,
  }));
  await page.goto('/gesture-balance-game');
  await page.getByRole('button', { name: '开启摄像头' }).click();
  await expect(page.getByText('正在启用角色面具…')).toBeVisible();
  await page.evaluate(() => {
    const hands = [[.15, .69], [.84, .75]].map(([x, y]) =>
      Array.from({ length: 21 }, (_, i) => ({ x, y: y + (i === 0 ? .04 : i === 9 ? -.04 : 0), z: 0 })));
    Object.assign(window, { previewHands: hands });
    (window as unknown as { releasePreview: () => void }).releasePreview();
  });
  await expect.poll(() => pixel(page, .16, .75)).toEqual([98, 227, 255, 255]);
  await expect.poll(() => pixel(page, .85, .69)).toEqual([255, 205, 107, 255]);
  await page.evaluate(() => Object.assign(window, { previewHands: [] }));
  await expect.poll(() => pixel(page, .16, .75)).toEqual([39, 240, 101, 255]);
  await expect.poll(() => pixel(page, .85, .69)).toEqual([39, 240, 101, 255]);
});

test('the selected emoji follows the face independently of the game character', async ({ page }) => {
  await page.addInitScript(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      const { a, b, c, d } = this.getTransform();
      Object.assign(window, { emojiScaleRatio: Math.hypot(a, b) / Math.hypot(c, d), emojiMaxWidth: maxWidth });
      fillText.call(this, text, x, y, maxWidth);
    };
  });
  await mockCamera(page);
  await page.route(/\/facePreviewLandmarker\.ts(?:\?|$)/, route => route.fulfill({
    contentType: 'application/javascript', body: mockFaceDetector,
  }));
  await page.goto('/gesture-balance-game');
  await page.getByRole('button', { name: '开启摄像头' }).click();
  await expect(page.getByText('正在启用角色面具…')).toBeVisible();
  await page.evaluate(() => (window as unknown as { releasePreview: () => void }).releasePreview());
  await expect(page.getByText('角色面具已启用')).toBeVisible();

  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'emojiScaleRatio'))).toBeCloseTo(1, 5);
  expect(await page.evaluate(() => Reflect.get(window, 'emojiMaxWidth'))).toBeUndefined();
  const characters = page.locator('.balance-characters button');
  await expect(characters).toHaveCount(3);
  await expect(page.getByRole('button', { name: /围巾雪人/ })).toHaveAttribute('aria-pressed', 'true');
  const frame = () => preview(page).evaluate(node => (node as HTMLCanvasElement).toDataURL());
  const picker = page.getByRole('group', { name: 'Emoji 表情' });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('button')).toHaveCount(20);
  await expect(picker).toHaveText(/^\p{Extended_Pictographic}+$/u);
  expect(await picker.evaluate(node => {
    const style = getComputedStyle(node);
    return [style.gridTemplateColumns.split(' ').length, style.gridTemplateRows.split(' ').length];
  })).toEqual([5, 4]);
  const heart = picker.getByRole('button', { name: '爱心眼' });
  const initial = await frame();
  await heart.click();
  await expect.poll(frame).not.toBe(initial);
  const selected = await frame();
  await page.getByRole('button', { name: /姜饼人/ }).click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(frame).toBe(selected);
  await page.evaluate(() => Object.assign(window, { previewMode: 'expressive' }));
  await expect.poll(frame).not.toBe(selected);
});

test('closes a late detector when navigation unmounts the preview', async ({ page }) => {
  await mockCamera(page);
  await page.route(/\/facePreviewLandmarker\.ts(?:\?|$)/, route => route.fulfill({
    contentType: 'application/javascript', body: mockFaceDetector,
  }));
  await page.goto('/gesture-balance-game');
  await page.getByRole('button', { name: '开启摄像头' }).click();
  await expect(page.getByText('正在启用角色面具…')).toBeVisible();
  await page.evaluate(() => {
    history.pushState(null, '', '/');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(preview(page)).toBeHidden();
  await page.evaluate(() => (window as unknown as { releasePreview: () => void }).releasePreview());
  await expect.poll(() => page.evaluate(() => {
    const state = window as unknown as { previewStream: MediaStream; previewCloses: number };
    return [state.previewStream.getVideoTracks()[0].readyState, state.previewCloses];
  })).toEqual(['ended', 1]);
});

test('runs the local Face Landmarker and renders a prerecorded face', async ({ page }, testInfo) => {
  const fixture = process.env.BALANCE_FACE_FIXTURE;
  test.skip(!fixture, 'Set BALANCE_FACE_FIXTURE to a local front-facing portrait to exercise the official model.');
  await page.addInitScript(base64 => {
    navigator.mediaDevices.getUserMedia = async () => {
      const image = new Image();
      image.src = `data:image/jpeg;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d')!;
      const paint = () => {
        ctx.fillStyle = '#244555';
        ctx.fillRect(0, 0, 640, 480);
        ctx.drawImage(image, 156, 0, 328, 410);
      };
      paint();
      setInterval(paint, 30);
      return canvas.captureStream(30);
    };
  }, (await readFile(fixture!)).toString('base64'));
  await page.goto('/gesture-balance-game');
  const modelResponse = page.waitForResponse(response => response.url().endsWith('/gesture-balance-game/face_landmarker.task'));
  await page.getByRole('button', { name: '开启摄像头' }).click();
  expect((await modelResponse).status()).toBe(200);
  await expect(page.getByText('角色面具已启用')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/已开启 · 双手 [0-2]\/2/)).toBeVisible();
  await expect.poll(() => pixel(page, .84, .72)).toEqual([36, 69, 85, 255]);
  await expect.poll(() => preview(page).evaluate(node => {
    const canvas = node as HTMLCanvasElement;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    return data.some((red, i) => i % 4 === 0 && red >= 245 && data[i + 1] >= 160 && data[i + 1] <= 235 && data[i + 2] < 110);
  })).toBe(true);
  await page.screenshot({ path: process.env.BALANCE_FACE_SCREENSHOT ?? testInfo.outputPath('character-camera-preview.png') });
});
