export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
export type Lane = -1 | 0 | 1;
type ItemPosition = { id: number; distance: number };
export type Item = ItemPosition & (
  | { kind: 'peppermint'; lane: Lane; height: number; reward: true }
  | { kind: 'wall' | 'air-wall'; lanes: readonly Lane[]; reward: false }
);
export type ItemKind = Item['kind'];
export const LANE_WIDTH = .85;
export const WALL_HEIGHT = .85;
export const AIR_WALL_BOTTOM = 2.05;
export const AIR_WALL_HEIGHT = .55;
const PLAYER_HEIGHT = 1.75;
const SIDE_LEAN = .48;
const lanes = [-1, 0, 1] as const;
const groundLayouts: readonly (readonly Lane[])[] = [[-1], [-1, 0], [-1, 0, 1], [0, 1], [1]];
const FALL_DURATION = .95;
const LEAN_RESPONSE = 24;
const FAST_DROP_SPEED = 11;
const MAX_DANGER_BOOST = 2.5;
const CONTACT_DISTANCE = .72;
const WALL_RECOVERY_SECONDS = 1.05;
const baseSpeedAt = (distance: number) => Math.min(16, 6 + distance * .018);
export function createGame() {
  return { distance: 0, speed: 6, score: 0, wallsCleared: 0, danger: 0, lean: 0, height: 0, velocity: 0, fallTime: null as number | null, ended: '' as string, items: [] as Item[], nextRow: 22, lastWallDistance: -Infinity, id: 0 };
}
export type Game = ReturnType<typeof createGame>;
export function getPlayerPose(g: Game) {
  const time = g.fallTime ?? 0;
  const direction = Math.sign(g.lean);
  return {
    x: g.lean * LANE_WIDTH + direction * 1.9 * time,
    y: g.height + 4.8 * time - 14 * time * time,
    roll: -g.lean * .65 - direction * 3.2 * time,
  };
}

export function stepGame(g: Game, dt: number, target: number, vertical: boolean | 'drop', random = Math.random) {
  if (g.ended) return;
  if (g.fallTime !== null) {
    g.fallTime = Math.min(FALL_DURATION, g.fallTime + dt);
    if (g.fallTime === FALL_DURATION) g.ended = '失去平衡';
    return;
  }
  g.lean += (clamp(target, -1, 1) - g.lean) * (1 - Math.exp(-dt * LEAN_RESPONSE));
  const excess = Math.max(0, Math.abs(g.lean) - .57);
  const dangerPressure = (g.danger / 100) ** 2;
  g.danger = clamp(g.danger + dt * (excess > 0 ? excess * 95 * (1 + 3 * dangerPressure) : -30), 0, 100);
  if (g.danger >= 100) { g.fallTime = 0; return; }
  if (vertical === true && g.height === 0) g.velocity = 6.8;
  if (vertical === 'drop' && g.height > 0) g.velocity = Math.min(g.velocity, -FAST_DROP_SPEED);
  g.height = Math.max(0, g.height + g.velocity * dt);
  if (g.height > 0 || g.velocity > 0) g.velocity -= 15 * dt; else g.velocity = 0;
  g.speed = baseSpeedAt(g.distance) + MAX_DANGER_BOOST * dangerPressure;
  const previousDistance = g.distance;
  g.distance += g.speed * dt;
  while (g.nextRow < g.distance + 65) {
    const layout = random();
    const category = random();
    if (category < .57) {
      g.items.push({ id: ++g.id, kind: 'peppermint', lane: lanes[Math.floor(layout * lanes.length)],
        distance: g.nextRow, reward: true, height: random() < .3 ? 1.35 : 0 });
    } else {
      const minGap = (baseSpeedAt(g.nextRow) + MAX_DANGER_BOOST) * WALL_RECOVERY_SECONDS + 2 * CONTACT_DISTANCE;
      g.nextRow = Math.max(g.nextRow, g.lastWallDistance + minGap);
      g.lastWallDistance = g.nextRow;
      const air = category >= .95;
      const occupied = air ? lanes : groundLayouts[Math.floor(layout * groundLayouts.length)];
      g.items.push({ id: ++g.id, kind: air ? 'air-wall' : 'wall', lanes: occupied, distance: g.nextRow, reward: false });
    }
    g.nextRow += 6 + random() * 3;
  }
  const playerLane: Lane = g.lean <= -SIDE_LEAN ? -1 : g.lean >= SIDE_LEAN ? 1 : 0;
  for (const item of g.items) {
    const clearDistance = item.distance + CONTACT_DISTANCE;
    if (!item.reward && previousDistance <= clearDistance && g.distance > clearDistance) g.wallsCleared++;
    if (Math.abs(item.distance - g.distance) > CONTACT_DISTANCE) continue;
    if (item.reward) {
      if (Math.abs((item.lane - g.lean) * LANE_WIDTH) <= .52 && Math.abs(g.height - item.height) < .7) {
        g.score += 100;
        item.distance = -100;
      }
    } else if (item.lanes.includes(playerLane)) {
      const hitsHeight = item.kind === 'wall'
        ? g.height < WALL_HEIGHT
        : g.height + PLAYER_HEIGHT > AIR_WALL_BOTTOM && g.height < AIR_WALL_BOTTOM + AIR_WALL_HEIGHT;
      if (hitsHeight) {
        g.ended = '撞到障碍物';
        break;
      }
    }
  }
  g.items = g.items.filter(item => item.distance > g.distance - 3);
}
