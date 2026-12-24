import type { HandLandmarkerResult, NormalizedLandmark } from '../../../services/handLandmarkerService';
import type { FingerInput, FingerName, Point } from '../types';

const TRAIL_LIMIT = 18;
export const LOST_HAND_TTL_MS = 180;

const FINGER_LANDMARKS: Record<FingerName, { label: string; pip: number; tip: number }> = {
  thumb: { label: '拇', pip: 2, tip: 4 },
  index: { label: '食', pip: 6, tip: 8 },
  middle: { label: '中', pip: 10, tip: 12 },
  ring: { label: '无', pip: 14, tip: 16 },
  pinky: { label: '小', pip: 18, tip: 20 },
};

export interface FingerTrack {
  input: FingerInput;
  lastSeenAt: number;
}

export function updateFingerTracks(
  result: HandLandmarkerResult,
  tracks: Map<string, FingerTrack>,
  now: number,
  mirrored: boolean,
) {
  const nextInputs: FingerInput[] = [];

  result.landmarks.forEach((landmarks, index) => {
    const handedness = normalizeHandedness(result.handedness[index]?.[0]?.categoryName);
    const handLabel = `${handedness}-${index}`;

    for (const finger of visibleFingersForHand(landmarks)) {
      const point = landmarkToPoint(landmarks[FINGER_LANDMARKS[finger].tip], mirrored);
      if (!point) {
        continue;
      }

      const id = `${handLabel}:${finger}`;
      const previous = tracks.get(id)?.input;
      const trail = [...(previous?.trail ?? []), point].slice(-TRAIL_LIMIT);
      const input: FingerInput = {
        finger,
        id,
        handLabel,
        handedness,
        held: false,
        point,
        trail,
      };

      tracks.set(id, { input, lastSeenAt: now });
      nextInputs.push(input);
    }
  });

  for (const [id, track] of tracks.entries()) {
    if (now - track.lastSeenAt > LOST_HAND_TTL_MS) {
      tracks.delete(id);
      continue;
    }

    if (!nextInputs.some((input) => input.id === id)) {
      nextInputs.push({ ...track.input, held: true });
    }
  }

  return nextInputs.sort((a, b) => a.id.localeCompare(b.id));
}

export function fingerShortLabel(finger: FingerName) {
  return FINGER_LANDMARKS[finger].label;
}

export function visibleFingersForHand(landmarks: NormalizedLandmark[]) {
  return (Object.keys(FINGER_LANDMARKS) as FingerName[]).filter((finger) =>
    isFingerExtended(landmarks, finger),
  );
}

function isFingerExtended(landmarks: NormalizedLandmark[], finger: FingerName) {
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const { pip, tip } = FINGER_LANDMARKS[finger];
  const pipPoint = landmarks[pip];
  const tipPoint = landmarks[tip];

  if (!wrist || !middleMcp || !pipPoint || !tipPoint) {
    return false;
  }

  if (finger === 'thumb') {
    return isThumbClearlyExtended(landmarks);
  }

  const palmAxis = vectorFromPoints(wrist, middleMcp);
  const tipProjection = dot(vectorFromPoints(wrist, tipPoint), palmAxis);
  const pipProjection = dot(vectorFromPoints(wrist, pipPoint), palmAxis);
  const tipDistance = landmarkDistance(tipPoint, wrist);
  const pipDistance = landmarkDistance(pipPoint, wrist);
  const straightness = fingerStraightness(landmarks, finger);
  const projectionRatio = finger === 'ring' ? 1.18 : finger === 'pinky' ? 1.14 : 1.16;
  const distanceRatio = finger === 'ring' ? 1.15 : finger === 'pinky' ? 1.1 : 1.14;
  const straightnessThreshold = finger === 'ring' ? 0.66 : finger === 'pinky' ? 0.58 : 0.64;

  return (
    tipProjection > pipProjection * projectionRatio &&
    tipDistance > pipDistance * distanceRatio &&
    straightness >= straightnessThreshold &&
    fingerSideIsPlausible(landmarks, finger)
  );
}

function landmarkDistance(a: NormalizedLandmark, b: NormalizedLandmark) {
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(a.x - b.x, a.y - b.y, dz * 0.45);
}

function isThumbClearlyExtended(landmarks: NormalizedLandmark[]) {
  const wrist = landmarks[0];
  const thumbCmc = landmarks[1];
  const thumbMcp = landmarks[2];
  const thumbIp = landmarks[3];
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const middleMcp = landmarks[9];

  if (!wrist || !thumbCmc || !thumbMcp || !thumbIp || !thumbTip || !indexMcp || !middleMcp) {
    return false;
  }

  const palmAxis = normalize(vectorFromPoints(wrist, middleMcp));
  const palmWidth = Math.max(0.001, landmarkDistance(indexMcp, landmarks[17] ?? indexMcp));
  const thumbTipFromWrist = vectorFromPoints(wrist, thumbTip);
  const thumbIpFromWrist = vectorFromPoints(wrist, thumbIp);
  const lateralTip = Math.abs(cross(thumbTipFromWrist, palmAxis));
  const lateralIp = Math.abs(cross(thumbIpFromWrist, palmAxis));
  const thumbStraightness = jointStraightness(thumbMcp, thumbIp, thumbTip);
  const farFromIndex = landmarkDistance(thumbTip, indexMcp) > palmWidth * 0.58;
  const clearlySideways = lateralTip > lateralIp * 1.1 && lateralTip > palmWidth * 0.32;
  const awayFromPalm = landmarkDistance(thumbTip, wrist) > landmarkDistance(thumbIp, wrist) * 1.03;

  return clearlySideways && farFromIndex && awayFromPalm && thumbStraightness > 0.44;
}

function fingerStraightness(landmarks: NormalizedLandmark[], finger: Exclude<FingerName, 'thumb'>) {
  const indexes: Record<Exclude<FingerName, 'thumb'>, [number, number, number]> = {
    index: [5, 6, 8],
    middle: [9, 10, 12],
    ring: [13, 14, 16],
    pinky: [17, 18, 20],
  };
  const [mcp, pip, tip] = indexes[finger];
  const mcpPoint = landmarks[mcp];
  const pipPoint = landmarks[pip];
  const tipPoint = landmarks[tip];

  if (!mcpPoint || !pipPoint || !tipPoint) {
    return 0;
  }

  return jointStraightness(mcpPoint, pipPoint, tipPoint);
}

function fingerSideIsPlausible(landmarks: NormalizedLandmark[], finger: Exclude<FingerName, 'thumb'>) {
  if (finger !== 'ring' && finger !== 'pinky') {
    return true;
  }

  const indexMcp = landmarks[5];
  const ringMcp = landmarks[13];
  const pinkyMcp = landmarks[17];
  const tip = landmarks[FINGER_LANDMARKS[finger].tip];

  if (!indexMcp || !ringMcp || !pinkyMcp || !tip) {
    return false;
  }

  const lateralAxis = normalize(vectorFromPoints(indexMcp, pinkyMcp));
  const palmWidth = Math.max(0.001, landmarkDistance(indexMcp, pinkyMcp));
  const tipSide = dot(vectorFromPoints(indexMcp, tip), lateralAxis);
  const ringSide = dot(vectorFromPoints(indexMcp, ringMcp), lateralAxis);
  const pinkySide = dot(vectorFromPoints(indexMcp, pinkyMcp), lateralAxis);

  if (finger === 'pinky') {
    const tipBeyondPinkyRoot = tipSide >= pinkySide - palmWidth * 0.18;
    const farFromRingRoot = landmarkDistance(tip, ringMcp) > palmWidth * 0.42;

    return tipBeyondPinkyRoot && farFromRingRoot;
  }

  return tipSide >= ringSide - palmWidth * 0.22;
}

function jointStraightness(
  base: NormalizedLandmark,
  joint: NormalizedLandmark,
  tip: NormalizedLandmark,
) {
  const a = normalize(vectorFromPoints(joint, base));
  const b = normalize(vectorFromPoints(joint, tip));

  return clamp(-dot(a, b), 0, 1);
}

function vectorFromPoints(a: NormalizedLandmark, b: NormalizedLandmark) {
  return {
    x: b.x - a.x,
    y: b.y - a.y,
    z: (b.z ?? 0) - (a.z ?? 0),
  };
}

function normalize(vector: { x: number; y: number; z: number }) {
  const length = Math.hypot(vector.x, vector.y, vector.z * 0.45) || 1;

  return {
    x: vector.x / length,
    y: vector.y / length,
    z: vector.z / length,
  };
}

function dot(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  return a.x * b.x + a.y * b.y + a.z * b.z * 0.45;
}

function cross(a: { x: number; y: number }, b: { x: number; y: number }) {
  return a.x * b.y - a.y * b.x;
}

function landmarkToPoint(landmark: NormalizedLandmark | undefined, mirrored: boolean): Point | null {
  if (!landmark) {
    return null;
  }

  return {
    x: clamp(mirrored ? 1 - landmark.x : landmark.x, 0, 1),
    y: clamp(landmark.y, 0, 1),
  };
}

function normalizeHandedness(handedness: string | undefined): FingerInput['handedness'] {
  if (handedness === 'Left') return 'left';
  if (handedness === 'Right') return 'right';
  return 'unknown';
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
