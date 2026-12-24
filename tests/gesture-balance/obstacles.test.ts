import { expect, test } from '@playwright/test';
import { createGame, stepGame, type Lane } from '../../src/pages/gesture-balance-game/rules';

const lanes = [-1, 0, 1] as const;
const groundPatterns: Lane[][] = [[-1], [-1, 0], [-1, 0, 1], [0, 1], [1]];

function encounter(kind: 'wall' | 'air-wall', occupied: Lane[], lane: Lane, height: number) {
  const game = createGame();
  const lean = lane;
  game.lean = lean;
  game.height = height;
  game.items.push({ id: 1, kind, lanes: occupied, distance: .5, reward: false });
  stepGame(game, 1 / 60, lean, false);
  return game.ended !== '';
}

for (const occupied of groundPatterns) {
  test(`ground wall occupying ${occupied.join(',')} blocks only those lanes at wire level`, () => {
    for (const lane of lanes) {
      expect(encounter('wall', occupied, lane, 0)).toBe(occupied.includes(lane));
      expect(encounter('wall', occupied, lane, 1)).toBe(false);
    }
  });
}

test('air walls allow walking underneath and block jumps in every lane', () => {
  for (const lane of lanes) {
    expect(encounter('air-wall', [...lanes], lane, 0)).toBe(false);
    expect(encounter('air-wall', [...lanes], lane, 1)).toBe(true);
  }
});

test('generation uses five ground layouts and only full-width air walls', () => {
  for (const [category, kind, layouts] of [
    [.6, 'wall', groundPatterns],
    [.97, 'air-wall', [lanes]],
  ] as const) {
    layouts.forEach((occupied, index) => {
      const game = createGame();
      const rolls = [(index + .5) / layouts.length, category, .5];
      stepGame(game, 0, 0, false, () => rolls.shift() ?? .5);
      expect(game.items[0]).toMatchObject({ kind, lanes: occupied });
    });
  }
});

test('a timed jump clears the full ground wall and lands before the next air wall', () => {
  const game = createGame();
  game.distance = 700;
  game.nextRow = 707;
  const rolls = [.5, .6, 0, .5, .97];
  for (let i = 0; i < 120; i++) {
    stepGame(game, 1 / 60, 0, i === 0, () => rolls.shift() ?? .5);
  }
  expect(game.ended).toBe('');
  expect(game.wallsCleared).toBe(2);
});

test('the game renders three segments for both full-width walls', async ({ page }) => {
  await page.goto('/gesture-balance-game');
  const segments = await page.evaluate(async () => {
    const sceneUrl = '/src/pages/gesture-balance-game/scene.ts';
    const source = await (await fetch(sceneUrl)).text();
    const threeUrl = source.match(/from "([^"]+\/three\.js[^\"]*)"/)?.[1];
    if (!threeUrl) throw new Error('Unable to find the scene’s Three.js module');
    const rulesUrl = '/src/pages/gesture-balance-game/rules.ts';
    const [{ createScene }, { createGame }, { Mesh, Vector3 }] = await Promise.all([
      import(sceneUrl), import(rulesUrl), import(threeUrl),
    ]);
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;inset:0';
    document.body.append(host);
    const scene = createScene(host);
    const game = createGame();
    game.items.push(
      { id: 1, kind: 'wall', lanes: [-1, 0, 1], distance: 7, reward: false },
      { id: 2, kind: 'air-wall', lanes: [-1, 0, 1], distance: 12, reward: false },
    );
    const result: number[][] = [];
    const original = Mesh.prototype.onBeforeRender;
    Mesh.prototype.onBeforeRender = function (...args: unknown[]) {
      const color = this.material.color?.getHex();
      if (color === 0xb66b37 || color === 0x4076ac) {
        const { x, y, z } = this.getWorldPosition(new Vector3());
        result.push([x, y, z]);
      }
      original.apply(this, args);
    };
    try {
      scene.render(game);
    } finally {
      Mesh.prototype.onBeforeRender = original;
      scene.dispose();
      host.remove();
    }
    return result.sort((a, b) => b[2] - a[2] || a[0] - b[0]);
  });
  expect(segments.slice(0, 3).map(([x, , z]) => [x, z])).toEqual([[-.85, -7], [0, -7], [.85, -7]]);
  expect(segments).toHaveLength(6);
  expect(segments.slice(3).map(([x, , z]) => [x, z])).toEqual([[-.85, -12], [0, -12], [.85, -12]]);
  for (const [, y] of segments.slice(3)) expect(y).toBeGreaterThan(2.05);
});
