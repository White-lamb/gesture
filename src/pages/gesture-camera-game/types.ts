export type GestureGamePhase = 'idle' | 'preparing' | 'playing' | 'game-over';

export type GestureId =
  | 'open-palm'
  | 'ok-hand'
  | 'victory'
  | 'finger-heart'
  | 'love-you'
  | 'call-me'
  | 'index-up'
  | 'thumbs-up'
  | 'fist'
  | 'hand-heart'
  | 'folded-hands';

export type CustomGestureId = `custom-${string}`;
export type AnyGestureId = GestureId | CustomGestureId;

export type GestureVisualAsset =
  | { type: 'emoji'; value: string }
  | { type: 'image'; src: string }
  | { type: 'text'; value: string };

export interface GestureDefinition {
  id: AnyGestureId;
  emoji: string;
  label: string;
  asset?: GestureVisualAsset;
  source?: 'gesture-library';
}

export type GestureRecognitionSource = 'custom-model' | 'landmark-fallback' | 'landmark-sample';

export interface GestureRound {
  groupIndex: number;
  gestures: GestureDefinition[];
  activeIndex: number;
  completedIds: AnyGestureId[];
  timeLimitMs: number;
}

export interface GestureGameResult {
  completedGroups: number;
  completedGestures: number;
  failedGesture: GestureDefinition | null;
  finalTimeLimitMs: number;
  endedReason: 'timeout';
}

export type PrepCountStep = 1 | 2 | 3 | 4;

export interface GestureGameSession {
  completedGroups: number;
  configError: string;
  phase: GestureGamePhase;
  prepCount: PrepCountStep | null;
  remainingMs: number;
  result: GestureGameResult | null;
  round: GestureRound | null;
}

export interface GestureMatch {
  confidence: number;
  gesture: GestureDefinition;
  matched: boolean;
  source: GestureRecognitionSource;
}

export interface ModelGesturePrediction {
  confidence: number;
  gestureId: AnyGestureId;
  source: 'custom-model';
}

export interface StableGestureMatch {
  activeMatch: GestureMatch | null;
  heldMs: number;
  isStableMatch: boolean;
  matches: GestureMatch[];
  requiredHoldMs: number;
}

export interface PhaseStatus {
  phase: string;
  mode: string;
  cameraLabel?: string;
  handsLabel?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export interface HandLandmarkFrame {
  handedness: 'left' | 'right' | 'unknown';
  landmarks: HandLandmarkPoint[];
}

export interface TrackedHandLandmarkFrame extends HandLandmarkFrame {
  worldLandmarks?: HandLandmarkPoint[];
}

export type FaceOverlayRegionKind = 'nose-to-chin' | 'whole-face';

export interface FaceOverlayRegion {
  confidence: number;
  height: number;
  kind: FaceOverlayRegionKind;
  width: number;
  x: number;
  y: number;
}

export interface GestureTrainingSample {
  createdAt: string;
  gestureId: CustomGestureId;
  hands: HandLandmarkFrame[];
  mirrored: boolean;
}

export interface GestureTrainingDataset {
  asset: GestureVisualAsset;
  exportedAt: string;
  gestureId: CustomGestureId;
  label: string;
  sampleType: 'hand-landmarks';
  samples: GestureTrainingSample[];
  schemaVersion: 1;
  source?: 'seed' | 'local';
}

export type CameraInputStatus = 'idle' | 'starting' | 'running' | 'error';

export interface FingerInput {
  finger: FingerName;
  id: string;
  handLabel: string;
  handedness: 'left' | 'right' | 'unknown';
  point: Point;
  trail: Point[];
  held: boolean;
}

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
