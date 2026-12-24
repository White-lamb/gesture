import * as THREE from 'three';

const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const fingerLimits = [
  { extension: -18, flexion: 80, spread: 22 },
  { extension: -5, flexion: 95, spread: 0 },
  { extension: -5, flexion: 60, spread: 0 },
];
const thumbLimits = [
  { extension: -25, flexion: 55, spread: 42 },
  { extension: -10, flexion: 55, spread: 14 },
  { extension: -10, flexion: 65, spread: 0 },
];
const radians = THREE.MathUtils.degToRad;

function curlAmount(points: THREE.Vector3[], base: number) {
  let length = 0;
  for (let index = base; index < base + 3; index++) {
    length += points[index].distanceTo(points[index + 1]);
  }
  return length > 1e-5 ? 1 - points[base].distanceTo(points[base + 3]) / length : 0;
}

function fistAmount(points: THREE.Vector3[]) {
  const palmAxis = points[9].clone().sub(points[0]);
  const palmLength = palmAxis.length();
  if (palmLength < 1e-5) return 0;
  const middleFingers = Math.min(curlAmount(points, 5), curlAmount(points, 9), curlAmount(points, 13));
  const pinky = THREE.MathUtils.smoothstep(curlAmount(points, 17), 0.08, 0.23);
  const thumbReach = Math.min(points[4].distanceTo(points[5]), points[4].distanceTo(points[9])) / palmLength;
  const thumbDirection = points[4].clone().sub(points[2]).normalize();
  const thumbAlongPalm = thumbDirection.dot(palmAxis.divideScalar(palmLength));
  const thumb = (1 - THREE.MathUtils.smoothstep(thumbReach, 0.65, 0.95))
    * (1 - THREE.MathUtils.smoothstep(thumbAlongPalm, 0.30, 0.48));
  return THREE.MathUtils.smoothstep(middleFingers, 0.22, 0.36) * pinky * thumb;
}

function palmRotation(points: THREE.Vector3[]) {
  const across = points[5].clone().sub(points[17]).normalize();
  const along = points[9].clone().sub(points[0]).normalize();
  const normal = across.clone().cross(along);
  if (normal.lengthSq() < 0.01) return null;
  normal.normalize();
  across.crossVectors(along, normal);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, along, normal));
}

export function createHandRig(asset: THREE.Group) {
  function joint(name: string) {
    const bone = asset.getObjectByName(name);
    if (!(bone instanceof THREE.Bone)) throw new Error(`Missing hand bone: ${name}`);
    return bone;
  }

  asset.updateMatrixWorld(true);
  const wrist = joint('Wrist');
  const origin = wrist.getWorldPosition(new THREE.Vector3());
  const bindPoints = [origin];
  const links = fingers.flatMap((name, finger) => {
    const bones = [1, 2, 3, 'Tip'].map(suffix => joint(`${name}${suffix}`));
    bones.forEach(bone => bindPoints.push(bone.getWorldPosition(new THREE.Vector3())));
    return bones.slice(0, 3).map((bone, index) => {
      const rest = bone.quaternion.clone();
      const direction = bones[index + 1].position.clone().normalize().applyQuaternion(rest);
      // The FUZE bind pose curls toward +Z on both hands.
      const inward = new THREE.Vector3(0, 0, 1).applyQuaternion(
        bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert(),
      );
      const hinge = direction.clone().cross(inward).normalize();
      const bend = hinge.clone().cross(direction).normalize();
      return {
        bone,
        rest,
        direction,
        hinge,
        bend,
        limits: (finger === 0 ? thumbLimits : fingerLimits)[index],
        previous: new THREE.Quaternion(),
        fistFlexion: radians(finger === 0 ? [18, 24, 14][index] : finger === 4 ? [48, 62, 32][index] : 0),
        thumbOpposition: finger === 0 && index === 0,
        index: finger * 4 + index + 1,
      };
    });
  });
  const bindRotation = palmRotation(bindPoints)?.invert();
  if (!bindRotation) throw new Error('Invalid hand bind pose');
  const modelHeight = new THREE.Box3().setFromObject(asset).getSize(new THREE.Vector3()).y;
  asset.traverse(object => {
    if (object instanceof THREE.SkinnedMesh) object.frustumCulled = false;
  });
  const mesh = new THREE.Group();
  mesh.add(asset);
  asset.position.sub(origin);
  mesh.visible = false;
  const target = new THREE.Vector3();
  const parentRotation = new THREE.Quaternion();
  const rotation = new THREE.Quaternion();
  const spreadRotation = new THREE.Quaternion();
  const opposition = new THREE.Vector3();

  return {
    mesh,
    update(points: THREE.Vector3[], center: THREE.Vector3, scale: number, immediate: boolean) {
      const palm = palmRotation(points);
      if (!palm) {
        mesh.visible = false;
        return;
      }
      const blend = immediate || !mesh.visible ? 1 : 0.5;
      mesh.visible = true;
      mesh.position.lerp(center, blend);
      mesh.scale.setScalar(THREE.MathUtils.lerp(mesh.scale.x, scale / modelHeight, blend));
      mesh.quaternion.slerp(palm.multiply(bindRotation), blend);
      const fist = fistAmount(points);
      for (const { bone, rest, direction, hinge, bend, limits, previous, index, fistFlexion, thumbOpposition } of links) {
        previous.copy(bone.quaternion);
        target.subVectors(points[index + 1], points[index]);
        if (!Number.isFinite(target.lengthSq()) || target.lengthSq() < 1e-8) continue;
        bone.parent!.getWorldQuaternion(parentRotation).invert();
        target.normalize().applyQuaternion(parentRotation);
        let flexion = THREE.MathUtils.clamp(
          Math.atan2(target.dot(bend), target.dot(direction)),
          radians(limits.extension),
          radians(limits.flexion),
        );
        let spread = THREE.MathUtils.clamp(
          Math.asin(THREE.MathUtils.clamp(target.dot(hinge), -1, 1)),
          -radians(limits.spread),
          radians(limits.spread),
        );
        if (fist > 0 && fistFlexion > 0) {
          flexion = THREE.MathUtils.lerp(flexion, Math.max(flexion, fistFlexion), fist);
          if (thumbOpposition) {
            opposition.subVectors(points[5], points[1]).normalize().applyQuaternion(parentRotation);
            const inwardSpread = Math.asin(THREE.MathUtils.clamp(opposition.dot(hinge), -1, 1));
            const limit = radians(limits.spread);
            spread = THREE.MathUtils.lerp(spread, THREE.MathUtils.clamp(inwardSpread, -limit, limit), fist);
          }
        }
        rotation.setFromAxisAngle(hinge, flexion);
        spreadRotation.setFromAxisAngle(bend, -spread);
        bone.quaternion.copy(rotation.multiply(spreadRotation).multiply(rest)).normalize();
      }
      // Solve each child against its parent's target pose before smoothing.
      for (const { bone, previous } of links) {
        bone.quaternion.copy(previous.slerp(bone.quaternion, blend)).normalize();
      }
    },
    dispose: () => disposeHandAsset(asset),
  };
}

export function disposeHandAsset(asset: THREE.Group) {
  asset.traverse(object => {
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => material.dispose());
    }
  });
}
