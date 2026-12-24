import * as THREE from 'three';
import { duckDrop, headHeight } from './rules';

function coatTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#efb148';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 1729;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const palette = ['#a75b25', '#b46a29', '#985021', '#bc702e', '#aa5f22'];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const x = col * 102.4 + (row % 2) * 41 + random() * 21;
      const y = row * 102.4 + random() * 23;
      const rotation = random() * 2;
      const points = Array.from({ length: 6 }, (_, i) => {
        const angle = (i / 6) * Math.PI * 2 + rotation + random() * 0.19;
        const r = 27 + random() * 19;
        return [Math.cos(angle) * r, Math.sin(angle) * r] as const;
      });
      ctx.fillStyle = palette[Math.floor(random() * palette.length)];
      // Repeat any spot that straddles the UV seam.
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
        ctx.beginPath();
        points.forEach(([px, py], i) => i ? ctx.lineTo(x + dx + px, y + dy + py) : ctx.moveTo(x + dx + px, y + dy + py));
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function pivot(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

export function createGiraffe() {
  const root = new THREE.Group();
  root.name = 'Giraffe';
  const body = pivot(root);
  const head = pivot(root);
  const coat = new THREE.MeshStandardMaterial({ map: coatTexture(), roughness: 0.88 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe7a33c, roughness: 0.9 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xffd68c, roughness: 0.9 });
  const mane = new THREE.MeshStandardMaterial({ color: 0x8b4726, roughness: 1 });
  const hoof = new THREE.MeshStandardMaterial({ color: 0x472a26, roughness: 0.82 });
  const earPink = new THREE.MeshStandardMaterial({ color: 0xd68a62, roughness: 0.95 });
  const eye = new THREE.MeshStandardMaterial({ color: 0x241b16, roughness: 0.35 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xfff9df });
  const sphere = new THREE.SphereGeometry(1, 16, 10);
  const faceted = new THREE.IcosahedronGeometry(1, 1);
  const legGeometry = new THREE.CylinderGeometry(0.68, 0.43, 1, 9);

  function shape(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number,
    sx: number, sy: number, sz: number, geometry: THREE.BufferGeometry = sphere) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  }

  shape(body, coat, 0, 1.78, 0.34, 0.50, 0.42, 0.93);
  shape(body, coat, 0, 1.83, -0.23, 0.42, 0.47, 0.48);
  const legs: { upper: THREE.Group; knee: THREE.Group; front: boolean; side: number }[] = [];
  for (const front of [true, false]) for (const side of [-1, 1]) {
    const upper = pivot(body, side * 0.29, 1.72, front ? -0.37 : 0.87);
    shape(upper, coat, 0, -0.32, 0, 0.25, 0.78, 0.28, legGeometry);
    const knee = pivot(upper, 0, -0.72, 0);
    shape(knee, gold, 0, -0.36, 0, 0.145, 0.78, 0.141, legGeometry);
    shape(knee, hoof, 0, -0.78, -0.045, 0.116, 0.14, 0.169, faceted);
    legs.push({ upper, knee, front, side });
  }
  const tail = pivot(body, 0, 1.82, 1.13);
  const tailStem = shape(tail, gold, 0, -0.26, 0.14, 0.078, 0.65, 0.078, legGeometry);
  tailStem.rotation.x = -0.45;
  shape(tail, mane, 0, -0.56, 0.3, 0.10, 0.17, 0.095, faceted).rotation.x = -0.42;

  shape(head, coat, 0, 0.1, -0.04, 0.29, 0.28, 0.37);
  shape(head, cream, 0, -0.03, -0.32, 0.266, 0.19, 0.255);
  shape(head, mane, 0, -0.135, -0.352, 0.232, 0.028, 0.157);
  shape(head, cream, 0, -0.166, -0.337, 0.225, 0.062, 0.171);
  const ears: { ear: THREE.Group; side: number }[] = [];
  for (const side of [-1, 1]) {
    const ear = pivot(head, side * 0.20, 0.22, 0.13);
    shape(ear, gold, side * 0.19, 0.055, 0.024, 0.234, 0.109, 0.093, faceted);
    shape(ear, earPink, side * 0.208, 0.059, -0.039, 0.155, 0.071, 0.048);
    ears.push({ ear, side });
    const horn = pivot(head, side * 0.139, 0.29, 0.035);
    horn.rotation.z = -side * 0.14;
    shape(horn, gold, 0, 0.098, 0, 0.098, 0.245, 0.098, legGeometry);
    shape(horn, mane, 0, 0.221, 0, 0.077, 0.074, 0.077, faceted);
    shape(head, cream, side * 0.236, 0.109, -0.164, 0.056, 0.097, 0.104);
    shape(head, eye, side * 0.273, 0.116, -0.163, 0.032, 0.06, 0.055);
    shape(head, shine, side * 0.298, 0.138, -0.148, 0.012, 0.016, 0.015);
    shape(head, mane, side * 0.17, 0.028, -0.514, 0.034, 0.032, 0.019);
  }

  const rings = 13;
  const sides = 16;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(rings * (sides + 1) * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  const uv = new Float32Array(positions.count * 2);
  const indices: number[] = [];
  const angles = Array.from({ length: sides + 1 }, (_, i) => i / sides * Math.PI * 2);
  for (let row = 0; row < rings; row++) for (let i = 0; i <= sides; i++) {
    const a = row * (sides + 1) + i;
    uv[a * 2] = i / sides;
    uv[a * 2 + 1] = row / (rings - 1) * 1.6;
    if (i < sides && row < rings - 1) {
      const b = a + sides + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  geometry.setAttribute('position', positions);
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const neck = new THREE.Mesh(geometry, coat);
  neck.frustumCulled = false;
  root.add(neck);
  const crest = Array.from({ length: 10 }, () => shape(root, mane, 0, 0, 0, 0.075, 0.117, 0.10, faceted));
  const axis = new THREE.Vector3();
  const side = new THREE.Vector3();
  const back = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);

  function pose(distance: number, headX: number, duck: number) {
    const phase = distance * (Math.PI * 2 / 4.0);
    const bob = Math.sin(phase - 0.4) * 0.074;
    body.position.y = bob + 0.04;
    body.rotation.x = Math.cos(phase) * 0.039;
    body.rotation.z = -headX * 0.045;
    for (const { upper, knee, front, side } of legs) {
      const step = phase + (front ? 0 : 2.15) + (side < 0 ? 0 : 0.72);
      upper.rotation.x = Math.sin(step) * 0.54 + (front ? 0.06 : -0.15);
      knee.rotation.x = (front ? 1 : -1) * (0.10 + 0.8 * Math.max(0, Math.sin(step - 0.25)));
    }
    tail.rotation.z = Math.sin(phase - 0.8) * 0.26;
    tail.rotation.x = Math.cos(phase) * 0.19;
    const topY = headHeight + bob * 0.44 - duck * duckDrop;
    head.position.set(headX, topY, 0);
    head.rotation.set(0.045 * Math.cos(phase), -0.38 - headX * 0.18, -headX * 0.13);
    for (const { ear, side } of ears) ear.rotation.z = side * (0.22 + Math.cos(phase + side * 0.5) * 0.12);

    const baseY = 1.91 + body.position.y;
    for (let row = 0; row < rings; row++) {
      const t = row / (rings - 1);
      const x = headX * t * t * (2 - t);
      const y = THREE.MathUtils.lerp(baseY, topY, t);
      const z = -0.29 * (1 - t) * (1 - t);
      const width = 0.155 + 0.147 * (1 - t) ** 2;
      const depth = 0.17 + 0.18 * (1 - t) ** 2;
      axis.set(headX * (4 * t - 3 * t * t), topY - baseY, 0.58 * (1 - t)).normalize();
      side.crossVectors(axis, zAxis).normalize();
      back.crossVectors(side, axis).normalize();
      for (let i = 0; i <= sides; i++) {
        const s = Math.cos(angles[i]) * width;
        const b = Math.sin(angles[i]) * depth;
        positions.setXYZ(row * (sides + 1) + i, x + s * side.x + b * back.x, y + s * side.y + b * back.y, z + s * side.z + b * back.z);
      }
      if (row > 1 && row < rings - 1) {
        const tuft = crest[row - 2];
        tuft.position.set(x, y, z + depth * 0.95);
        tuft.rotation.z = Math.atan2(-axis.x, axis.y);
        tuft.rotation.x = -0.24;
      }
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  return { root, pose };
}
