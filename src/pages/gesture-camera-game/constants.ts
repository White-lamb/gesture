import type { GestureRecognitionSource, PhaseStatus } from './types';
import { publicAsset } from '../../app/publicAssets';

export const GESTURES_PER_GROUP = 4;
export const INITIAL_TIME_LIMIT_MS = 3000;
export const MIN_TIME_LIMIT_MS = 1000;
export const TIME_LIMIT_STEP_MS = 250;
export const GESTURE_MATCH_CONFIDENCE_THRESHOLD = 0.6;
export const GESTURE_STABLE_HOLD_MS = 400;
export const GROUP_GAP_WAIT_MS = 2000;
export const CUSTOM_GESTURE_MODEL_PATH = publicAsset('models/gesture-camera-game.task');
export const FACE_OVERLAY_ENABLED = false;
export const FACE_DETECTOR_MODEL_PATH = publicAsset('mediapipe/models/face_detector_short_range.tflite');
export const DEFAULT_GESTURE_RECOGNITION_SOURCE: GestureRecognitionSource = 'landmark-fallback';

export const PHASE_TWO_STATUS: PhaseStatus = {
  phase: '阶段 2',
  mode: '手势识别',
  cameraLabel: '摄像头待启动',
  handsLabel: '等待手势',
};
