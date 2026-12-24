import { expect, test } from '@playwright/test';

test('the gingerbread character stands upright with its feet on the wire', async ({ page }) => {
  await page.goto('/gesture-balance-game');
  await page.evaluate(async () => {
    const sceneUrl = '/src/pages/gesture-balance-game/scene.ts';
    const source = await (await fetch(sceneUrl)).text();
    const threeUrl = source.match(/from "([^"]+\/three\.js[^\"]*)"/)?.[1];
    if (!threeUrl) throw new Error('Unable to find the scene’s Three.js module');
    const { Box3, Mesh, Vector3 } = await import(threeUrl);
    const original = Mesh.prototype.onBeforeRender;
    Mesh.prototype.onBeforeRender = function (...args: unknown[]) {
      if (this.name === 'gingerbread_man') {
        const box = new Box3().setFromObject(this);
        const { y: height, z: depth } = box.getSize(new Vector3());
        Object.assign(window, { gingerbreadBounds: { height, depth, feet: box.min.y } });
      }
      original.apply(this, args);
    };
  });
  await page.getByRole('button', { name: '姜饼人' }).click();
  const bounds = () => page.evaluate(() => Reflect.get(window, 'gingerbreadBounds') as
    { height: number; depth: number; feet: number } | undefined);
  await expect.poll(async () => (await bounds())?.height).toBeGreaterThan(1.5);
  const { depth, feet } = (await bounds())!;
  expect(depth).toBeLessThan(.4);
  expect(feet).toBeCloseTo(0, 5);
});
