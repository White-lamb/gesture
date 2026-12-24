import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { publicAsset } from '../../app/publicAssets';
import { createGiraffe } from './giraffe';
import { overheadClearance, type Obstacle } from './rules';

export type RunnerFrame = {
  distance: number;
  headX: number;
  duck: number;
  obstacles: readonly Obstacle[];
};

type Scenery = { x: number; y: number; z: number; scale: number; angle: number };
const cycleLength = 128;
const fogColor = 0xc3dfba;
const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 1 });
const groundMaterial = (color: number) => new THREE.MeshBasicMaterial({ color });

function randomFrom(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function disposeResources(...roots: THREE.Object3D[]) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const bitmaps = new Set<ImageBitmap>();
  roots.forEach(root => root.traverse(object => {
    if (object instanceof THREE.InstancedMesh) object.dispose();
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material));
  }));
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) bitmaps.add(texture.image);
    texture.dispose();
  }
  bitmaps.forEach(bitmap => bitmap.close());
  geometries.forEach(geometry => geometry.dispose());
}

function forestLayout() {
  const random = randomFrom(71019);
  const treeNames = ['Tree_1_A_Color1', 'Tree_2_A_Color1', 'Tree_3_A_Color1', 'Tree_4_A_Color1'];
  const undergrowth = ['Bush_1_A_Color1', 'Bush_2_A_Color1', 'Rock_1_A_Color1'];
  const rows = new Map([...treeNames, ...undergrowth].map(name => [name, [] as Scenery[]]));
  const plant = (name: string, x: number, y: number, z: number, scale: number) => {
    rows.get(name)!.push({ x, y, z, scale, angle: random() * Math.PI * 2 });
  };
  for (let i = 0; i < 24; i++) for (const side of [-1, 1]) {
    const z = -i * cycleLength / 24 - random() * 3;
    plant(treeNames[Math.floor(random() * treeNames.length)], side * (4.6 + random() * 2.7), 0, z, 1.0 + random() * 0.58);
    plant(treeNames[Math.floor(random() * treeNames.length)], side * (9.5 + random() * 6), 0, z - 1.4, 1.25 + random() * 0.5);
    plant(undergrowth[0], side * (2.5 + random() * 1.3), 0, z - 0.1, 1.7 + random() * 2.4);
    plant(undergrowth[1], side * (3 + random() * 1.6), 0, z - 2.0, 0.9 + random() * 1.5);
    if (i % 2 === 0) plant(undergrowth[2], side * (2.9 + random() * 1.0), 0, z + 0.8, 0.48 + random() * 0.6);
  }
  return rows;
}

function createForestBatch(asset: THREE.Object3D, layout: Scenery[]) {
  const group = new THREE.Group();
  const batches: { mesh: THREE.InstancedMesh; modelMatrix: THREE.Matrix4 }[] = [];
  asset.updateMatrixWorld(true);
  asset.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const mesh = new THREE.InstancedMesh(object.geometry, object.material, layout.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    batches.push({ mesh, modelMatrix: object.matrixWorld.clone() });
  });
  const pose = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  return {
    group,
    follow(distance: number) {
      for (let i = 0; i < layout.length; i++) {
        const { x, y, z, scale, angle } = layout[i];
        pose.position.set(x, y, 14 - THREE.MathUtils.euclideanModulo(14 - z - distance, cycleLength));
        pose.rotation.y = angle;
        pose.scale.setScalar(scale);
        pose.updateMatrix();
        for (const { mesh, modelMatrix } of batches) mesh.setMatrixAt(i, matrix.multiplyMatrices(pose.matrix, modelMatrix));
      }
      for (const { mesh } of batches) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function addBackdrop(scene: THREE.Scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(143, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { horizon: { value: new THREE.Color(fogColor) }, zenith: { value: new THREE.Color(0x78bcb6) } },
    vertexShader: 'varying vec3 direction; void main() { direction = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 horizon; uniform vec3 zenith; varying vec3 direction;
      void main() {
        float height = smoothstep(-0.035, 0.66, normalize(direction).y);
        gl_FragColor = vec4(mix(horizon, zenith, height), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10;
  sky.position.z = -10;
  scene.add(sky);

  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), groundMaterial(0x6d963a));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(0, -0.025, -77);
  scene.add(lawn);

  // Repeating vertex-painted ribbons give the path soft shoulders and two faint ruts.
  const tileLength = 36;
  const colors = [0x6d963a, 0x819747, 0xb8a16c, 0xa98d58, 0xc4ad7a, 0xb19662, 0xc0a46c, 0x829947, 0x6d963a];
  const edges = [-3.12, -2.64, -2.14, -1.18, -0.10, 1.02, 2.18, 2.61, 3.15];
  const random = randomFrom(2225);
  const positions: number[] = [];
  const vertexColors: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= 18; j++) for (let i = 0; i < edges.length; i++) {
    const end = j === 0 || j === 18;
    positions.push(edges[i] + (end ? 0 : (random() - 0.5) * 0.28), 0, -j * tileLength / 18);
    const shade = new THREE.Color(colors[i]);
    if (!end && i > 0 && i < edges.length - 1) shade.multiplyScalar(0.90 + random() * 0.21);
    vertexColors.push(shade.r, shade.g, shade.b);
    if (j < 18 && i < edges.length - 1) {
      const a = j * edges.length + i;
      const b = a + edges.length;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const pathGeometry = new THREE.BufferGeometry();
  pathGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  pathGeometry.setAttribute('color', new THREE.Float32BufferAttribute(vertexColors, 3));
  pathGeometry.setIndex(indices);
  const pathMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const tiles = Array.from({ length: 5 }, () => new THREE.Mesh(pathGeometry, pathMat));
  scene.add(...tiles);

  const fleckGeometry = new THREE.CircleGeometry(1, 5);
  fleckGeometry.rotateX(-Math.PI / 2);
  const flecks = new THREE.InstancedMesh(fleckGeometry, groundMaterial(0xffffff), 175);
  flecks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flecks.frustumCulled = false;
  const fleckLayout = Array.from({ length: flecks.count }, (_, i) => {
    const onRoad = i < 64;
    const side = i % 2 ? -1 : 1;
    const x = side * (onRoad ? random() * 2.25 : 2.4 + random() * 9);
    const z = 14 - random() * cycleLength;
    const size = onRoad ? 0.03 + random() * 0.1 : 0.08 + random() * 0.32;
    const color = new THREE.Color(onRoad ? (i % 3 ? 0xc0a470 : 0xa68854) : (i % 4 ? 0x779e40 : 0xa7b452));
    flecks.setColorAt(i, color);
    return { x, z, size, angle: random() * Math.PI };
  });
  scene.add(flecks);
  const particle = new THREE.Object3D();

  return (distance: number) => {
    const start = 14 + (distance % tileLength);
    tiles.forEach((tile, i) => { tile.position.z = start - i * tileLength; });
    fleckLayout.forEach(({ x, z, size, angle }, i) => {
      particle.position.set(x, 0.012, 14 - THREE.MathUtils.euclideanModulo(14 - z - distance, cycleLength));
      particle.rotation.y = angle;
      particle.scale.set(size, 1, size * 0.55);
      particle.updateMatrix();
      flecks.setMatrixAt(i, particle.matrix);
    });
    flecks.instanceMatrix.needsUpdate = true;
  };
}

function createBranch() {
  const branch = new THREE.Group();
  const bark = matte(0xa34d35);
  const groove = matte(0x77382a);
  const fresh = matte(0xf2ab65);
  const heartwood = matte(0xde8655);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  function limb(from: [number, number, number], to: [number, number, number], r1: number, r2: number, material = bark) {
    a.set(...from);
    b.set(...to).sub(a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, b.length(), 10), material);
    mesh.position.copy(a).addScaledVector(b, 0.5);
    mesh.quaternion.setFromUnitVectors(up, b.normalize());
    branch.add(mesh);
  }
  // Positive-side template: the tip overhangs the centerline by 0.18.
  // The bank-side root extends beyond the 1.65-wide playable half of the trail.
  limb([2.21, 0, 0.02], [2.08, 3.42, 0.03], 0.34, 0.28);
  limb([2.19, 0.20, 0.02], [2.20, 3.33, 0.315], 0.04, 0.035, groove);
  limb([2.13, 3.40, 0], [1.40, 3.57, -0.035], 0.31, 0.295);
  limb([1.47, 3.55, -0.035], [-0.156, 3.55, 0.02], 0.295, 0.225);
  limb([-0.154, 3.55, 0.02], [-0.18, 3.55, 0.02], 0.222, 0.219, fresh);
  limb([-0.177, 3.55, 0.02], [-0.184, 3.55, 0.02], 0.144, 0.142, heartwood);
  limb([-0.182, 3.55, 0.02], [-0.19, 3.55, 0.02], 0.096, 0.092, fresh);
  limb([1.37, 3.73, -0.13], [1.59, 4.06, -0.21], 0.133, 0.056);
  limb([1.59, 4.06, -0.21], [1.604, 4.08, -0.215], 0.056, 0.054, fresh);
  limb([1.9, 3.44, 0.245], [0.95, 3.43, 0.242], 0.046, 0.029, groove);
  limb([1.12, 3.68, 0.206], [0.07, 3.66, 0.209], 0.038, 0.019, groove);
  return branch;
}

function createOverhead() {
  const gate = new THREE.Group();
  const wood = matte(0x59485d);
  const stripe = matte(0xf5ca52);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(4.64, 0.38, 0.56), wood);
  beam.position.y = overheadClearance + 0.19;
  gate.add(beam);
  for (const x of [-2.14, 2.14]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.28, overheadClearance, 8), wood);
    post.position.set(x, overheadClearance / 2, 0);
    gate.add(post);
  }
  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.34, 0.04), stripe);
  banner.position.set(0, beam.position.y, 0.29);
  gate.add(banner);
  const arrow = new THREE.Shape();
  arrow.moveTo(-0.14, 0.03);
  arrow.lineTo(-0.044, 0.03);
  arrow.lineTo(-0.044, 0.12);
  arrow.lineTo(0.044, 0.12);
  arrow.lineTo(0.044, 0.03);
  arrow.lineTo(0.14, 0.03);
  arrow.lineTo(0, -0.12);
  arrow.closePath();
  const cue = new THREE.Mesh(new THREE.ShapeGeometry(arrow), wood);
  cue.position.set(0, beam.position.y, 0.314);
  gate.add(cue);
  return gate;
}

function makeContactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(32, 32, 3, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(56, 43, 24, 0.45)');
  gradient.addColorStop(1, 'rgba(56, 43, 24, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.75), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.026, 0.30);
  return shadow;
}

export function createGiraffeScene(host: HTMLElement) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(fogColor);
  scene.fog = new THREE.FogExp2(fogColor, 0.021);
  const camera = new THREE.PerspectiveCamera(41, 1, 0.15, 174);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.append(renderer.domElement);

  const skyLight = new THREE.HemisphereLight(0xfff2d0, 0xa2a55f, 2.02);
  const sun = new THREE.DirectionalLight(0xffdfab, 2.15);
  sun.position.set(-4, 12, 7);
  scene.add(skyLight, sun);

  const followGround = addBackdrop(scene);
  const giraffe = createGiraffe();
  scene.add(giraffe.root, makeContactShadow());
  const branchTemplate = createBranch();
  const overheadTemplate = createOverhead();
  const branches = new Map<number, THREE.Group>();
  const forest: ReturnType<typeof createForestBatch>[] = [];
  let disposed = false;
  let drawable = false;
  let distanceDrawn = Number.NaN;
  let lastFrame: RunnerFrame = { distance: 0, headX: 0, duck: 0, obstacles: [] };

  function draw(force = false) {
    if (!drawable || disposed) return;
    const { distance, headX, duck, obstacles } = lastFrame;
    if (force || distanceDrawn !== distance) {
      followGround(distance);
      forest.forEach(batch => batch.follow(distance));
      distanceDrawn = distance;
    }
    giraffe.pose(distance, headX, duck);
    const active = new Set<number>();
    for (const { id, at, side, kind } of obstacles) {
      const z = distance - at;
      if (z > 8 || z < -110) continue;
      active.add(id);
      let branch = branches.get(id);
      if (!branch) {
        branch = (kind === 'overhead' ? overheadTemplate : branchTemplate).clone(true);
        branches.set(id, branch);
        scene.add(branch);
      }
      branch.scale.x = kind === 'overhead' ? 1 : side;
      branch.position.z = z;
    }
    for (const [id, branch] of branches) {
      if (active.has(id)) continue;
      scene.remove(branch);
      branches.delete(id);
    }
    renderer.render(scene, camera);
  }

  function resize() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    drawable = width > 0 && height > 0;
    if (!drawable) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const extra = THREE.MathUtils.clamp((0.86 - camera.aspect) * 5.8, 0, 4.2);
    camera.position.set(2.12 / (1 + extra * 0.75), 3.43 + 0.42 * extra, 7.72 + extra);
    // Leave room for the floating camera preview when the viewport is narrow.
    const portraitLift = THREE.MathUtils.clamp((0.8 - camera.aspect) * 2.2, 0, 1);
    camera.lookAt(0.16 / (1 + extra), 1.92 + portraitLift, -2.22);
    camera.fov = 41 + 8 * Math.max(0, 0.65 - camera.aspect);
    camera.updateProjectionMatrix();
    draw(true);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  // A simple silhouette keeps the trail legible while the original assets stream in.
  const fallback = new THREE.Group();
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), matte(0x4c7e44));
  crown.scale.set(1.1, 1.9, 1.13);
  crown.position.y = 3.15;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, 2.65, 7), matte(0x735c37));
  stem.position.y = 1.315;
  fallback.add(crown, stem);
  const forestRows = forestLayout();
  const fallbackBatches = new Map(['Tree_1_A_Color1', 'Tree_3_A_Color1'].map(name => {
    const batch = createForestBatch(fallback, forestRows.get(name)!);
    forest.push(batch);
    scene.add(batch.group);
    return [name, batch] as const;
  }));
  draw(true);

  const loader = new GLTFLoader();
  for (const [name, placements] of forestRows) {
    loader.load(publicAsset(`gesture-giraffe-run/forest/${name}.gltf`), ({ scene: asset }) => {
      if (disposed) {
        disposeResources(asset);
        return;
      }
      const batch = createForestBatch(asset, placements);
      forest.push(batch);
      scene.add(batch.group);
      const silhouette = fallbackBatches.get(name);
      if (silhouette) {
        scene.remove(silhouette.group);
        forest.splice(forest.indexOf(silhouette), 1);
        silhouette.group.traverse(object => { if (object instanceof THREE.InstancedMesh) object.dispose(); });
        fallbackBatches.delete(name);
        if (!fallbackBatches.size) disposeResources(fallback);
      }
      draw(true);
    }, undefined, () => { /* Keep the procedural trees if the pack is unavailable. */ });
  }

  return {
    render(frame: RunnerFrame) {
      lastFrame = frame;
      draw();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      disposeResources(scene, branchTemplate, overheadTemplate);
      fallbackBatches.clear();
      renderer.dispose();
      renderer.domElement.remove();
      branches.clear();
      forest.length = 0;
      scene.clear();
    },
  };
}
