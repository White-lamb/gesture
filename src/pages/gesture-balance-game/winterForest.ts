import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { publicAsset } from '../../app/publicAssets';

const evergreens = ['Tree_4_A', 'Tree_4_B', 'Tree_4_C', 'Tree_1_A', 'Tree_3_A'];
const bareTrees = ['Tree_Bare_1_A', 'Tree_Bare_2_B'];
const rocks = ['Rock_1_D', 'Rock_3_H'];
const bushes = ['Bush_2_A', 'Bush_3_A', 'Bush_4_A'];
const forestModels = [...evergreens, ...bareTrees, ...rocks, ...bushes];

export const snowGroundY = -3.7;
const rowCount = 18;
const rowSpacing = 8;
const cycleLength = rowCount * rowSpacing;
const recycleBehindCamera = 14;
const between = (min: number, max: number) => min + Math.random() * (max - min);
const pick = (models: string[]) => models[Math.floor(Math.random() * models.length)];

type Placement = { anchor: THREE.Group; height: number };

export function createWinterForest(loader: GLTFLoader, wirePost: THREE.Mesh, disposed: () => boolean) {
  const root = new THREE.Group();
  root.name = 'KayKit winter forest';
  const rows: THREE.Group[] = [];
  const placements = new Map(forestModels.map(model => [model, [] as Placement[]]));

  function place(row: THREE.Group, model: string, x: number, z: number, height: number) {
    const anchor = new THREE.Group();
    anchor.position.set(x, snowGroundY, z);
    anchor.rotation.y = between(0, Math.PI * 2);
    row.add(anchor);
    placements.get(model)!.push({ anchor, height });
  }

  while (rows.length < rowCount) {
    const row = new THREE.Group();
    rows.push(row);
    root.add(row);
    row.add(wirePost.clone());
    for (const side of [-1, 1]) {
      const treePool = Math.random() < .34 ? bareTrees : evergreens;
      place(row, pick(treePool), side * between(5.8, 8.7), between(-3.3, 3.3), between(5, 7.4));
      place(row, pick(evergreens), side * between(11, 16), between(-3.3, 3.3), between(7, 10.6));
      place(row, pick(evergreens), side * between(20, 30), between(-3.7, 3.7), between(8, 13));
      place(row, pick(rocks), side * between(4.1, 7.8), between(-3.5, 3.5), between(.48, 1.25));
      place(row, pick(bushes), side * between(5, 11), between(-3.5, 3.5), between(.55, 1.15));
    }
  }

  for (const [model, instances] of placements) {
    loader.load(publicAsset(`gesture-balance-game/forest/${model}.gltf`), ({ scene }) => {
      if (disposed() || !instances.length) {
        scene.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return;
          object.geometry.dispose();
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
        });
        return;
      }

      const bounds = new THREE.Box3().setFromObject(scene);
      const center = bounds.getCenter(new THREE.Vector3());
      for (const { anchor, height } of instances) {
        const object = scene.clone();
        const scale = height / (bounds.max.y - bounds.min.y);
        object.scale.setScalar(scale);
        object.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
        anchor.add(object);
      }
    }, undefined, error => {
      if (!disposed()) console.warn(`Could not load winter forest model ${model}`, error);
    });
  }

  function follow(distance: number) {
    rows.forEach((row, index) => {
      const z = distance - index * rowSpacing;
      // Recycle a complete row after its last object has passed behind the camera.
      row.position.z = z - Math.floor((z - recycleBehindCamera) / cycleLength + 1) * cycleLength;
    });
  }
  follow(0);
  return { root, follow };
}
