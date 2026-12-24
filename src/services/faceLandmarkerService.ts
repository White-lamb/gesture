import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { publicAsset } from '../app/publicAssets';

export async function createFaceLandmarker() {
  const vision = await FilesetResolver.forVisionTasks(publicAsset('mediapipe/wasm'));
  return FaceLandmarker.createFromOptions(vision, {
    baseOptions: { delegate: 'CPU', modelAssetPath: publicAsset('gesture-balance-game/face_landmarker.task') },
    numFaces: 2,
    runningMode: 'VIDEO',
  });
}