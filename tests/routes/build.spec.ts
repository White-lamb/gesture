import { expect, test } from '@playwright/test';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { build, preview } from 'vite';
import type { RollupOutput } from 'rollup';
import viteConfig from '../../vite.config';
import configuredRoutes from '../../routes.config';
import { routeCatalog, type ToolRoutePath } from '../../build/route-catalog';
import { toolRoutes } from '../../build/tool-routes';

// Vite's programmatic build sets NODE_ENV if it is unset. Do not leak that
// setting to the dev-server tests running later in the same Playwright worker.
const originalNodeEnv = process.env.NODE_ENV;
test.afterEach(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
});

const outDir = resolve('.evidence/route-build/dist');
const sizeOf = (path: string): number => statSync(path).isDirectory()
  ? readdirSync(path).reduce((size, name) => size + sizeOf(resolve(path, name)), 0)
  : statSync(path).size;

const profiles: { name: string; paths: ToolRoutePath[] }[] = [
  { name: 'configured', paths: configuredRoutes },
  { name: 'all (reordered)', paths: [...configuredRoutes].reverse() },
  { name: 'balance only', paths: ['/gesture-balance-game'] },
  { name: 'gesture only', paths: ['/gesture-camera-game'] },
  { name: 'flappy only', paths: ['/gesture-flappy-bird'] },
  { name: 'giraffe only', paths: ['/gesture-giraffe-run'] },
  { name: 'home only', paths: [] },
];

for (const { name, paths } of profiles) {
  test(`${name}: excludes disabled code/assets and loads pages on demand`, async ({ page }) => {
    const result = await build({
      ...viteConfig,
      configFile: false,
      // Keep the real build settings; change only the selected routes for this build.
      plugins: viteConfig.plugins!.map(plugin =>
        plugin && !Array.isArray(plugin) && 'name' in plugin && plugin.name === 'tool-routes'
          ? toolRoutes(paths) : plugin),
      build: { ...viteConfig.build, outDir, emptyOutDir: true },
      logLevel: 'silent',
    }) as RollupOutput;
    const chunks = result.output.filter(output => output.type === 'chunk');
    const modules = chunks.flatMap(chunk => Object.keys(chunk.modules));
    expect(JSON.parse(readFileSync(resolve(outDir, 'routes.json'), 'utf8'))).toEqual(['/', ...paths]);
    for (const [path, route] of Object.entries(routeCatalog)) {
      const enabled = paths.includes(path as ToolRoutePath);
      expect(existsSync(resolve(outDir, path.slice(1), 'index.html'))).toBe(enabled);
      expect(modules.some(id => id.includes(`/src/pages${path}/`))).toBe(enabled);
      for (const directory of route.publicDirs) {
        const needed = paths.some(enabledPath => [...routeCatalog[enabledPath].publicDirs].includes(directory));
        expect(existsSync(resolve(outDir, '_public', directory))).toBe(needed);
      }
    }
    expect(modules.some(id => id.includes('/node_modules/@mediapipe/'))).toBe(paths.length > 0);
    console.log(`${name}: ${(sizeOf(outDir) / 1024 / 1024).toFixed(2)} MiB`);

    const server = await preview({
      configFile: false,
      base: viteConfig.base,
      build: { outDir },
      preview: { host: '127.0.0.1', port: 0, strictPort: true },
    });
    const address = server.httpServer.address();
    if (!address || typeof address === 'string') throw new Error('Missing preview address');
    const origin = `http://127.0.0.1:${address.port}`;
    const base = `${origin}${viteConfig.base?.replace(/\/$/, '') ?? ''}`;
    const requests: string[] = [];
    const errors: string[] = [];
    page.on('request', request => requests.push(request.url()));
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(`${base}/`);
      await expect(page.getByRole('heading', { name: '手势游戏合集' })).toBeVisible();
      expect(await page.locator('.index-page__link').evaluateAll(links => links.map(link => (link as HTMLAnchorElement).href))).toEqual(paths.map(path => `${base}${path}`));
      if (paths.includes('/gesture-balance-game')) {
        await expect(page.locator(`.index-page__link[href="${viteConfig.base?.replace(/\/$/, '')}/gesture-balance-game"]`)).toContainText('钢丝挑战');
      }
      expect(requests.some(url => /Gesture\w+Page-|\/mediapipe\//.test(url))).toBe(false);
      if (paths.length) {
        await page.locator('.index-page__link').first().click();
        await expect(page).toHaveURL(`${base}${paths[0]}`);
        await page.goBack();
        await expect(page.getByRole('heading', { name: '手势游戏合集' })).toBeVisible();
      }
      for (const path of Object.keys(routeCatalog) as ToolRoutePath[]) {
        requests.length = 0;
        await page.goto(`${base}${path}`);
        if (!paths.includes(path)) {
          await expect(page.getByRole('heading', { name: '页面不存在' })).toBeVisible();
          expect(requests.some(url => /Gesture\w+Page-|\/mediapipe\//.test(url))).toBe(false);
        } else if (path === '/gesture-flappy-bird') {
          await expect(page.getByRole('heading', { name: '笨鸟先飞' })).toBeVisible();
          await expect(page.getByText('开启摄像头后，右手比 OK 开始飞行。')).toBeVisible();
          expect(requests.some(url => /Gesture(?:Camera|Balance)GamePage-|\/mediapipe\//.test(url))).toBe(false);
        } else if (path === '/gesture-balance-game') {
          await expect(page.getByRole('heading', { name: '钢丝挑战' })).toBeVisible();
          await expect.poll(() => page.locator('.balance-character-portrait').evaluateAll(images =>
            images.filter(image => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0).length,
          )).toBe(3);
        } else if (path === '/gesture-giraffe-run') {
          await expect(page.getByRole('heading', { name: '长颈鹿森林跑' })).toBeVisible();
          await expect(page.getByRole('button', { name: '开始奔跑' })).toBeDisabled();
          await expect(page.locator('.giraffe-scene canvas')).toBeVisible();
          await expect.poll(() => requests.some(url => /\/gesture-giraffe-run\/forest\/.*\.gltf$/.test(url))).toBe(true);
          expect(requests.some(url => /\/gesture-balance-game\/forest\//.test(url))).toBe(false);
        } else {
          await expect(page.getByRole('region', { name: '摄像头手势识别游戏' })).toBeVisible();
          await expect.poll(() => requests.some(url => url.endsWith('/_public/gesture-camera-game/gesture-playground-bg.png'))).toBe(true);
        }
        // Loading a tool directly must not fetch the homepage's animation or stylesheet.
        expect(requests.some(url => /\/IndexPage-/.test(url))).toBe(false);
      }
      expect(errors).toEqual([]);
    } finally {
      await new Promise<void>((resolveClose, reject) => server.httpServer.close(error => error ? reject(error) : resolveClose()));
    }
  });
}

test('invalid and duplicate routes fail with a clear configuration error', () => {
  expect(() => toolRoutes(['/missing'])).toThrow('未知路由');
  expect(() => toolRoutes(['/gesture-camera-game', '/gesture-camera-game'])).toThrow('重复配置');
});
