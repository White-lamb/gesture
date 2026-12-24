import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { publicAsset } from '../app/publicAssets';

export async function createPoseLandmarker() {
  const vision = await FilesetResolver.forVisionTasks(publicAsset('mediapipe/wasm'));
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: { delegate: 'CPU', modelAssetPath: publicAsset('gesture-giraffe-run/pose_landmarker_lite.task') },
    numPoses: 1,
    runningMode: 'VIDEO',
  });
}
