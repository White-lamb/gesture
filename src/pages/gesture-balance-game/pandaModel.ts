import * as THREE from 'three';
import { drawPandaDetails, pandaColors } from './pandaFace';

export function createPandaModel() {
  const panda = new THREE.Group();
  panda.name = 'Z shirt panda';
  const sphere = new THREE.SphereGeometry(1, 32, 20);
  const { fur, gray, ink } = pandaColors;
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  function material(color: string) {
    let result = materials.get(color);
    if (!result) {
      result = new THREE.MeshStandardMaterial({ color, roughness: .86 });
      materials.set(color, result);
    }
    return result;
  }
  function oval(color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, roll = 0) {
    const mesh = new THREE.Mesh(sphere, material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.z = roll;
    panda.add(mesh);
  }
  function stroke(color: string, radius: number, points: [number, number, number][]) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
    panda.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8), material(color)));
    for (const point of [points[0], points[points.length - 1]]) oval(color, ...point, radius, radius, radius);
  }

  for (const side of [-1, 1]) {
    oval(gray, side * .115, .09, .045, .13, .09, .17);
    oval(gray, side * .37, .59, 0, .16, .24, .155, side * .28);
    oval(fur, side * .45, .44, .025, .12, .115, .12);
    oval(ink, side * .43, 1.5, -.015, .164, .164, .135);
    oval(gray, side * .43, 1.5, .013, .128, .129, .12);
  }
  oval(fur, 0, .42, 0, .34, .31, .235);
  oval(gray, 0, .56, 0, .375, .29, .254);

  stroke(ink, .024, [[0, 1.59, 0], [-.095, 1.68, 0], [-.085, 1.77, 0]]);
  stroke(ink, .021, [[0, 1.6, .004], [0, 1.69, .006], [.022, 1.75, .006]]);
  stroke(ink, .02, [[0, 1.598, -.004], [.077, 1.649, -.004], [.09, 1.71, -.004]]);

  // Project the flat facial illustration onto the front hemisphere only.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d')!;
  context.fillStyle = fur;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(256, 256);
  context.scale(256, 256);
  drawPandaDetails(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.SphereGeometry(1, 48, 32, 0, Math.PI);
  const positions = face.getAttribute('position');
  const uv = face.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + .5 * positions.getX(i), .5 + .5 * positions.getY(i));
  const front = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map: texture, roughness: .86 }));
  const back = new THREE.Mesh(face, material(fur));
  back.rotation.y = Math.PI;
  const head = new THREE.Group();
  head.position.y = 1.18;
  head.scale.set(.59, .452, .38);
  head.add(front, back);
  panda.add(head);

  // The mark is readable from the chase camera and in a front view.
  for (const side of [-1, 1]) {
    const mark: [number, number, number][] = [
      [-.106 * side, .64, .252 * side], [.106 * side, .658, .252 * side],
      [-.097 * side, .478, .252 * side], [.113 * side, .494, .252 * side],
    ];
    for (let i = 1; i < mark.length; i++) stroke(fur, .021, [mark[i - 1], mark[i]]);
  }
  panda.rotation.y = Math.PI;
  return { panda, texture };
}
