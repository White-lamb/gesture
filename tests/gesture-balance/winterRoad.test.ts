import { test, expect } from '@playwright/test';

test('the game loads every winter road mesh and its buffer', async ({ page }) => {
  const roadAssets = new Map<string, number>();
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (path.includes('/gesture-balance-game/road/')) roadAssets.set(path.split('/').pop()!, response.status());
  });
  await page.goto('/gesture-balance-game');
  await expect(page.getByRole('heading', { name: '钢丝挑战' })).toBeVisible();
  await expect.poll(() => Object.fromEntries(roadAssets)).toEqual(Object.fromEntries(
    ['path_A', 'path_B', 'path_C', 'path_D'].flatMap(name => [
      [`${name}.gltf`, 200], [`${name}.bin`, 200],
    ]),
  ));
});

test('recycling preserves visible tiles, freezes, and resets with game distance', async () => {
  const { roadTileAt, ROAD_TILE_COUNT, ROAD_TILE_LENGTH } = await import('../../src/pages/gesture-balance-game/winterRoad');
  const tiles = (distance: number) => Array.from({ length: ROAD_TILE_COUNT }, (_, slot) => roadTileAt(slot, distance));
  const initial = tiles(0);
  const before = tiles(14 - .001);
  const after = tiles(14 + .001);
  const recycled = after.filter((tile, slot) => tile.index !== before[slot].index);
  expect(recycled).toHaveLength(1);
  expect(recycled[0].z).toBeLessThan(-90);
  for (const [slot, tile] of after.entries()) {
    if (tile.index !== before[slot].index) continue;
    expect(tile.z - before[slot].z).toBeCloseTo(.002);
    expect(tile.variant).toBe(before[slot].variant);
  }
  expect(tiles(14 + .001)).toEqual(after);
  expect(tiles(0)).toEqual(initial);
  for (const distance of [0, 14, 125.4, 1240.2]) {
    const ordered = tiles(distance).sort((a, b) => a.z - b.z);
    expect(new Set(ordered.map(tile => tile.variant)).size).toBe(4);
    for (let i = 1; i < ordered.length; i++) {
      expect(ordered[i].z - ordered[i - 1].z).toBeCloseTo(ROAD_TILE_LENGTH);
    }
  }
});


