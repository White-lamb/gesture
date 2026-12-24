import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { publicAsset } from '../../app/publicAssets';
import { snowGroundY } from './winterForest';

const models = ['path_A', 'path_B', 'path_C', 'path_D'] as const;
export const ROAD_TILE_LENGTH = 3.2;
export const ROAD_TILE_COUNT = 44;
const recycleBehindCamera = 14;
const roadCycle = ROAD_TILE_COUNT * ROAD_TILE_LENGTH;

function sample(index: number, salt: number) {
  let bits = Math.imul(index ^ salt, 0x9e3779b1);
  bits = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b);
  return ((bits ^ (bits >>> 13)) >>> 0) / 2 ** 32;
}

export function roadTileAt(slot: number, distance: number) {
  const cycles = Math.floor((distance - slot * ROAD_TILE_LENGTH - recycleBehindCamera) / roadCycle) + 1;
  const index = slot + cycles * ROAD_TILE_COUNT;
  return {
    index,
    z: distance - index * ROAD_TILE_LENGTH,
    variant: Math.floor(sample(index, 0x38fd) * models.length),
  };
}

// Both tiles bordering a cut sample the same profile so the ice and snow
// shoulders meet without gaps even when a tile is recycled.
const crossSections = 3;
const crossRoad = [-1, -.76, -.48, 0, .48, .76, 1];
const bedIndices: number[] = [];
for (let row = 0; row < crossSections - 1; row++) {
  for (let col = 0; col < crossRoad.length - 1; col++) {
    const a = row * crossRoad.length + col;
    const b = a + crossRoad.length;
    bedIndices.push(a, a + 1, b, b, a + 1, b + 1);
  }
}
const packedSnow = new THREE.Color(0x677f94);
const ice = new THREE.Color(0xa1bbcf);
const looseSnow = new THREE.Color(0xe2f1fc);

function shapeBed(geometry: THREE.BufferGeometry, index: number) {
  const positions = geometry.getAttribute('position');
  const colors = geometry.getAttribute('color');
  const color = new THREE.Color();
  for (let row = 0; row < crossSections; row++) {
    const edge = index * 2 + row;
    const z = ROAD_TILE_LENGTH * (.5 - row / (crossSections - 1));
    const center = .38 * (sample(edge, 0x8b) - .5);
    for (const [col, offset] of crossRoad.entries()) {
      const side = col < crossRoad.length / 2 ? 0x46 : 0x161;
      const width = 2.08 + .52 * sample(edge, side);
      const noise = sample(edge, 0x350 + col);
      const shoulder = THREE.MathUtils.smoothstep(Math.abs(offset), .43, 1);
      const y = Math.abs(offset) === 1 ? .009 : .039 + shoulder * (.015 + noise * .07);
      color.copy(packedSnow).lerp(ice, noise * .48).lerp(looseSnow, shoulder);
      const vertex = row * crossRoad.length + col;
      positions.setXYZ(vertex, center + offset * width, y, z);
      colors.setXYZ(vertex, color.r, color.g, color.b);
    }
  }
  positions.needsUpdate = true;
  colors.needsUpdate = true;
}

export function createWinterRoad(loader: GLTFLoader, disposed: () => boolean) {
  const root = new THREE.Group();
  root.name = 'KayKit winter road';
  root.position.y = snowGroundY;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const templates: (THREE.Group | undefined)[] = [];
  const tiles = Array.from({ length: ROAD_TILE_COUNT }, () => {
    const group = new THREE.Group();
    const stones = new THREE.Group();
    const bed = new THREE.BufferGeometry();
    const vertexCount = crossSections * crossRoad.length;
    const normals = Array.from({ length: vertexCount }, () => [0, 1, 0]).flat();
    bed.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    for (const attribute of ['position', 'color']) {
      bed.setAttribute(attribute, new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    }
    bed.setIndex(bedIndices);
    bed.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3.4);
    group.add(new THREE.Mesh(bed, material), stones);
    root.add(group);
    return { group, bed, stones, index: NaN, variant: -1 };
  });

  function setStones(tile: typeof tiles[number]) {
    tile.stones.clear();
    const template = templates[tile.variant];
    if (template) tile.stones.add(template.clone());
  }

  function follow(distance: number) {
    tiles.forEach((tile, slot) => {
      const { index, z, variant } = roadTileAt(slot, distance);
      tile.group.position.z = z;
      if (index === tile.index) return;
      tile.index = index;
      shapeBed(tile.bed, index);
      tile.stones.position.set(.32 * (sample(index, 0xdca) - .5), .027, .16 * (sample(index, 0xf6) - .5));
      tile.stones.rotation.y = Math.floor(sample(index, 0xe52) * 4) * Math.PI / 2
        + .17 * (sample(index, 0xd1c) - .5);
      const scale = .90 + .14 * sample(index, 0xf72);
      tile.stones.scale.set(scale, 1, scale);
      if (variant === tile.variant) return;
      tile.variant = variant;
      setStones(tile);
    });
  }

  follow(0);
  models.forEach((model, variant) => {
    loader.load(publicAsset(`gesture-balance-game/road/${model}.gltf`), ({ scene }) => {
      if (disposed()) {
        scene.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return;
          object.geometry.dispose();
          for (const mat of Array.isArray(object.material) ? object.material : [object.material]) mat.dispose();
        });
        return;
      }

      const bounds = new THREE.Box3().setFromObject(scene);
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const scale = 3.18 / Math.max(size.x, size.z);
      scene.scale.set(scale, 1.12, scale);
      scene.position.set(-center.x * scale, -bounds.min.y * 1.12, -center.z * scale);
      templates[variant] = scene;
      for (const tile of tiles) if (tile.variant === variant) setStones(tile);
    }, undefined, error => {
      if (!disposed()) console.warn(`Could not load winter road model ${model}`, error);
    });
  });
  return { root, follow, templates };
}
