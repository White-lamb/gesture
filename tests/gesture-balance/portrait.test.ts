import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`portrait layout at ${viewport.width}×${viewport.height}`, async ({ browser }) => {
    const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true });
    try {
      await page.goto('/gesture-balance-game');
      const camera = page.getByRole('img', { name: '角色摄像头预览' });
      const card = page.locator('.balance-card');
      await expect(camera).toBeVisible();
      await expect(card).toBeVisible();
      expect(await page.locator('.balance-overlay').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
      const preview = (await camera.boundingBox())!;
      const cameraPanel = (await page.locator('.balance-camera').boundingBox())!;
      const panel = (await card.boundingBox())!;
      const hud = (await page.locator('.balance-hud').boundingBox())!;
      expect(preview.x + preview.width).toBeGreaterThan(viewport.width - 24);
      expect(preview.y).toBeLessThan(24);
      expect(hud.x + hud.width).toBeLessThan(preview.x);
      expect(panel.y).toBeGreaterThan(cameraPanel.y + cameraPanel.height);
      expect(panel.y + panel.height).toBeLessThanOrEqual(viewport.height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
      const picker = page.getByRole('group', { name: 'Emoji 表情' });
      await expect(picker).toBeHidden();
      await page.getByRole('button', { name: '选择摄像头表情' }).tap();
      await expect(picker).toBeVisible();
      await picker.getByRole('button', { name: '爱心眼' }).tap();
      await expect(picker).toBeHidden();
      await page.getByRole('button', { name: '姜饼人' }).tap();
      await expect(page.getByRole('button', { name: '姜饼人' })).toHaveAttribute('aria-pressed', 'true');

    } finally {
      await page.close();
    }
  });
}
