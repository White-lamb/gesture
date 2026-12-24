import { useEffect, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { publicAsset } from '../../../../app/publicAssets';
import type { TrackedHandLandmarkFrame } from '../../types';
import { createHandRig, disposeHandAsset } from './handRig';

interface HandStageProps {
  videoRef: RefObject<HTMLVideoElement>;
  hands: TrackedHandLandmarkFrame[];
  mirrored: boolean;
}

export default function HandStage({ videoRef, hands, mirrored }: HandStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const input = useRef({ hands, mirrored });
  input.current = { hands, mirrored };
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      setStatus('error');
      return;
    }
    const scene = new THREE.Scene();
    renderer.setClearColor(0x000000, 0);
    scene.add(new THREE.HemisphereLight(0xfff1dc, 0x6c9394, 2.2));
    const key = new THREE.DirectionalLight(0xfff0d6, 2.8);
    key.position.set(-3, 5, 8);
    scene.add(key);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
    camera.position.z = 8;
    const resize = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      camera.right = width / height;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    let disposed = false;
    let frame = 0;
    let lastMirror = input.current.mirrored;
    const rigs = new Map<string, ReturnType<typeof createHandRig>>();
    const loader = new GLTFLoader();
    const loadHand = async (side: 'left' | 'right') => {
      const file = side === 'left' ? 'l_smooth_open.glb' : 'r_smooth_open.glb';
      const { scene: asset } = await loader.loadAsync(publicAsset(`gesture-camera-game/models/${file}`));
      if (disposed) {
        disposeHandAsset(asset);
        return;
      }
      try {
        const rig = createHandRig(asset);
        rigs.set(side, rig);
        scene.add(rig.mesh);
      } catch (error) {
        disposeHandAsset(asset);
        throw error;
      }
    };
    void Promise.all([loadHand('left'), loadHand('right')]).then(() => {
      if (!disposed) setStatus('ready');
    }).catch(() => {
      if (!disposed) setStatus('error');
    });

    const draw = () => {
      const current = input.current;
      const aspect = (videoRef.current?.videoWidth || 4) / (videoRef.current?.videoHeight || 3);
      const used = new Set<string>();
      for (const hand of current.hands) {
        if (hand.landmarks.length !== 21) continue;
        const wrist = hand.landmarks[0];
        const world = hand.worldLandmarks;
        const points = world?.length === 21 && world.every(({ x, y, z }) => Number.isFinite(x + y + z))
          ? world.map(({ x, y, z }) => new THREE.Vector3(current.mirrored ? -x : x, -y, -z))
          : hand.landmarks.map(({ x, y, z }) => new THREE.Vector3(x * aspect, -y, -z * aspect));
        const sidematch = hand.handedness === 'unknown'
          ? (hand.landmarks[5].x < hand.landmarks[17].x ? 'right' : 'left')
          : current.mirrored ? (hand.handedness === 'left' ? 'right' : 'left') : hand.handedness;
        const side = used.has(sidematch) ? (sidematch === 'left' ? 'right' : 'left') : sidematch;
        const rig = rigs.get(side);
        if (!rig) continue;
        used.add(side);
        const extent = Math.min(1, camera.right);
        const scale = extent * (current.hands.length > 1 ? 0.62 : 0.78);
        const center = new THREE.Vector3(
          THREE.MathUtils.clamp((wrist.x - 0.5) * aspect * camera.right, -camera.right + scale, camera.right - scale),
          THREE.MathUtils.clamp((0.5 - wrist.y) * 0.7 - 0.13, -0.36, 0.22),
          0,
        );
        rig.update(points, center, scale, lastMirror !== current.mirrored);
      }
      for (const [side, rig] of rigs) {
        if (!used.has(side)) rig.mesh.visible = false;
      }
      lastMirror = current.mirrored;
      renderer.render(scene, camera);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      rigs.forEach(rig => rig.dispose());
      renderer.dispose();
    };
  }, [videoRef]);

  return (
    <div className="game-stage__hands">
      <canvas ref={canvasRef} aria-label="实时 3D 手部模型" />
      {status !== 'ready' && <span className="game-stage__model-status" role="status">
        {status === 'loading' ? '正在加载手部模型' : '手部模型暂不可用'}
      </span>}
    </div>
  );
}
