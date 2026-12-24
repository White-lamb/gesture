import { expect, test } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { build } from 'vite';

const outDir = resolve('.evidence/route-build/toy');
// B 站开放能力：构建与打包规范。上传后只保留白名单内的静态文件。
const extensions = new Set(('html htm css js json wasm webmanifest map txt data md csv tsv xml lrc ini pdf ' +
  'png jpg jpeg gif svg webp avif ico woff2 woff ttf eot otf mp3 wav ogg m4a mp4 webm mov ' +
  'atlas ani part nani unityweb pck sog bin dat glb hdr cconb skel dbbin resj resjson csf mix hva vxl').split(' '));
const allowed = (path: string) => extensions.has(extname(path).slice(1).toLowerCase());
test.beforeAll(async () => {
  await build({ base: './', build: { outDir, emptyOutDir: true }, logLevel: 'silent' });
});

test('Toy upload preserves every packaged resource', () => {
  const files = readdirSync(outDir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
  expect(files.filter(file => !allowed(file.name)).map(file => file.name)).toEqual([]);
});

test('Toy iframe uses click-triggered camera access and releases streams on return', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://host.test/', route => route.fulfill({
    contentType: 'text/html',
    body: '<iframe width="960" height="650" src="https://toy.test/preview/index.html"></iframe>',
  }));
  await page.route('https://toy.test/preview/**', route => {
    const asset = new URL(route.request().url()).pathname.slice('/preview/'.length);
    if (!allowed(asset)) {
      console.warn('Filtered by Toy:', asset);
      return route.fulfill({ status: 404, body: 'Not found' });
    }
    return route.fulfill({ path: resolve(outDir, asset) });
  });
  await page.route('https://s1.hdslb.com/**/toy-sdk.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      window.toy = {
        async requestCamera(options) {
          if (!navigator.userActivation.isActive || options.facingMode !== 'user') throw Error('Invalid request');
          if (window.deny) throw { type: 'user_denied' };
          if (window.wait) await new Promise(done => window.resume = done);
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const stream = canvas.captureStream(10);
          const id = setInterval(() => ctx.fillRect(0, 0, 300, 150), 100);
          stream.cleanup = () => clearInterval(id);
          return stream;
        },
        async stopMedia(stream) {
          stream.cleanup();
          stream.getTracks().forEach(track => track.stop());
          window.stops = (window.stops || 0) + 1;
        },
        async getContainerState() { return {safeArea: {top: 40}}; },
        onContainerChange() { throw Error('Unsupported on Web'); }
      };`,
  }));
  await page.goto('https://host.test/');
  const frame = page.frames().find(f => f.url().startsWith('https://toy.test/'))!;
  const links = frame.locator('.index-page__link');
  const start = frame.getByRole('button', { name: /^(开启|打开)摄像头$/ });
  const back = frame.getByRole('link', { name: '返回合集' });
  const stops = () => frame.evaluate(() => Reflect.get(window, 'stops'));
  await page.route('**/hand_landmarker.bin', route => route.fulfill({ status: 404, body: 'Not found' }), { times: 1 });
  await links.nth(2).click();
  await start.click();
  await expect(frame.getByText('手势模型加载失败，请重试。')).toBeVisible({ timeout: 15000 });
  await expect.poll(stops).toBe(1);
  await start.click();
  await expect(frame.getByText('请用右手比 OK 手势').first()).toBeVisible({ timeout: 20000 });
  await back.click();
  await expect.poll(stops).toBe(2);
  const ready = ['摄像头运行中', '已开启 · 双手', '请用右手比 OK 手势', '请让头部和双肩进入画面'];
  for (let i = 0; i < ready.length; i++) {
    await links.nth(i).click();
    await start.click();
    await expect(frame.getByText(ready[i]).first()).toBeVisible({ timeout: 20000 });
    await back.click();
    await expect.poll(stops).toBe(i + 3);
  }
  await links.first().click();
  await frame.evaluate(() => Reflect.set(window, 'deny', true));
  await start.click();
  await expect(frame.getByText('请允许摄像头访问后重试。')).toBeVisible();
  await frame.evaluate(() => { Object.assign(window, { deny: false, wait: true }); });
  await start.click();
  await back.click();
  await expect(links).toHaveCount(4);
  await frame.evaluate(() => Reflect.get(window, 'resume')());
  await expect.poll(stops).toBe(7);
  expect(errors).toEqual([]);
});
