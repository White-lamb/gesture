import { PROJECT_GESTURE_LIBRARY_DATASETS } from '../gesture-library';
import type {
  CustomGestureId,
  GestureDefinition,
  GestureTrainingDataset,
  GestureTrainingSample,
  GestureVisualAsset,
} from '../types';

export const TRAINING_WORKSPACE_DATASETS_CHANGE_EVENT = 'gesture-camera-game.training-workspace-datasets-change';
const TRAINING_WORKSPACE_DATASETS_STORAGE_KEY = 'gesture-camera-game.training.workspace-datasets.v1';
const HIDDEN_TRAINING_DATASETS_STORAGE_KEY = 'gesture-camera-game.training.hidden-datasets.v1';
const LEGACY_SAMPLES_STORAGE_KEY = 'gesture-camera-game.training.samples.v1';

export function readRecognitionDatasets() {
  return mergeTrainingDatasets(PROJECT_GESTURE_LIBRARY_DATASETS);
}

export function readTrainingWorkspaceDatasets() {
  const hiddenGestureIds = readHiddenTrainingDatasetIds();
  const datasets = mergeTrainingDatasets([
    ...PROJECT_GESTURE_LIBRARY_DATASETS,
    ...readLegacySampleDatasets(),
    ...readStoredDatasets(TRAINING_WORKSPACE_DATASETS_STORAGE_KEY),
  ]);

  return datasets.filter((dataset) => !hiddenGestureIds.has(dataset.gestureId));
}

export function writeTrainingWorkspaceDataset(dataset: GestureTrainingDataset) {
  const storedDatasets = readStoredDatasets(TRAINING_WORKSPACE_DATASETS_STORAGE_KEY);
  const nextDatasets = mergeTrainingDatasets([
    ...storedDatasets.filter((storedDataset) => storedDataset.gestureId !== dataset.gestureId),
    dataset,
  ]);

  removeHiddenTrainingDatasetId(dataset.gestureId);
  window.localStorage.setItem(TRAINING_WORKSPACE_DATASETS_STORAGE_KEY, JSON.stringify(nextDatasets));
  window.dispatchEvent(new Event(TRAINING_WORKSPACE_DATASETS_CHANGE_EVENT));
}

export function deleteTrainingWorkspaceDataset(gestureId: CustomGestureId) {
  const nextDatasets = readStoredDatasets(TRAINING_WORKSPACE_DATASETS_STORAGE_KEY).filter(
    (dataset) => dataset.gestureId !== gestureId,
  );

  addHiddenTrainingDatasetId(gestureId);
  window.localStorage.setItem(TRAINING_WORKSPACE_DATASETS_STORAGE_KEY, JSON.stringify(nextDatasets));
  window.dispatchEvent(new Event(TRAINING_WORKSPACE_DATASETS_CHANGE_EVENT));
}

export function createGestureDefinitionFromDataset(dataset: GestureTrainingDataset): GestureDefinition {
  return {
    asset: dataset.asset,
    emoji: gestureEmojiFromAsset(dataset.asset),
    id: dataset.gestureId,
    label: dataset.label,
    source: 'gesture-library',
  };
}

export function mergeTrainingDatasets(datasets: GestureTrainingDataset[]) {
  const datasetById = new Map<CustomGestureId, GestureTrainingDataset>();

  for (const dataset of datasets) {
    const currentDataset = datasetById.get(dataset.gestureId);
    const nextSamples = mergeTrainingSamples([...(currentDataset?.samples ?? []), ...dataset.samples]);

    datasetById.set(dataset.gestureId, {
      ...dataset,
      asset: dataset.asset,
      label: dataset.label,
      samples: nextSamples,
    });
  }

  return [...datasetById.values()];
}

export function mergeTrainingSamples(samples: GestureTrainingSample[]) {
  const samplesByKey = new Map<string, GestureTrainingSample>();

  for (const sample of samples) {
    samplesByKey.set(sampleKey(sample), sample);
  }

  return [...samplesByKey.values()];
}

export function assetValueFromAsset(asset: GestureVisualAsset | undefined) {
  if (!asset) {
    return null;
  }

  return asset.type === 'image' ? asset.src : asset.value;
}

export function buildGestureAsset(type: GestureVisualAsset['type'], value: string): GestureVisualAsset {
  if (type === 'image') {
    return { type, src: value };
  }

  return { type, value };
}

function readStoredDatasets(storageKey: string): GestureTrainingDataset[] {
  try {
    const stored = window.localStorage.getItem(storageKey);
    return stored ? (JSON.parse(stored) as GestureTrainingDataset[]) : [];
  } catch {
    return [];
  }
}

function readHiddenTrainingDatasetIds() {
  try {
    const stored = window.localStorage.getItem(HIDDEN_TRAINING_DATASETS_STORAGE_KEY);
    return new Set<CustomGestureId>(stored ? (JSON.parse(stored) as CustomGestureId[]) : []);
  } catch {
    return new Set<CustomGestureId>();
  }
}

function writeHiddenTrainingDatasetIds(gestureIds: Set<CustomGestureId>) {
  window.localStorage.setItem(HIDDEN_TRAINING_DATASETS_STORAGE_KEY, JSON.stringify([...gestureIds]));
}

function addHiddenTrainingDatasetId(gestureId: CustomGestureId) {
  const hiddenGestureIds = readHiddenTrainingDatasetIds();
  hiddenGestureIds.add(gestureId);
  writeHiddenTrainingDatasetIds(hiddenGestureIds);
}

function removeHiddenTrainingDatasetId(gestureId: CustomGestureId) {
  const hiddenGestureIds = readHiddenTrainingDatasetIds();
  hiddenGestureIds.delete(gestureId);
  writeHiddenTrainingDatasetIds(hiddenGestureIds);
}

function readLegacySampleDatasets(): GestureTrainingDataset[] {
  try {
    const stored = window.localStorage.getItem(LEGACY_SAMPLES_STORAGE_KEY);
    const samples = stored ? (JSON.parse(stored) as GestureTrainingSample[]) : [];
    const samplesByGesture = samples.reduce((groups, sample) => {
      groups.set(sample.gestureId, [...(groups.get(sample.gestureId) ?? []), sample]);
      return groups;
    }, new Map<CustomGestureId, GestureTrainingSample[]>());

    return [...samplesByGesture.entries()].map(([gestureId, gestureSamples]) => ({
      asset: { type: 'text', value: gestureId },
      exportedAt: new Date().toISOString(),
      gestureId,
      label: '未命名手势',
      sampleType: 'hand-landmarks',
      samples: gestureSamples,
      schemaVersion: 1,
    }));
  } catch {
    return [];
  }
}

function gestureEmojiFromAsset(asset: GestureVisualAsset) {
  if (asset.type === 'emoji') {
    return asset.value;
  }

  if (asset.type === 'text') {
    return asset.value;
  }

  return '图';
}

function sampleKey(sample: GestureTrainingSample) {
  return `${sample.gestureId}:${sample.createdAt}:${sample.hands.length}`;
}
