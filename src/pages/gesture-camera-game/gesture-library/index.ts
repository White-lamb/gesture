import type { GestureTrainingDataset } from '../types';
import custom001Dataset from './custom-2fee9ddc-6231-49aa-8918-b9bf53c90de4.json';
import custom002Dataset from './custom-17e2dc60-8cc4-4e2c-b91b-9397fb1472e6.json';
import custom003Dataset from './custom-23ace20e-cc79-43f1-af35-79e7f9e12e20.json';
import custom004Dataset from './custom-366c4573-85c2-4210-8048-bd51bbb383e2.json';
import custom005Dataset from './custom-675e969c-6424-4813-b8d5-843cdba45c6c.json';
import custom006Dataset from './custom-af4f3604-7bdf-4b74-a81d-22e6516e5b17.json';
import custom007Dataset from './custom-ea2ad910-5f2b-409d-9b26-db6258eacdb7.json';
import custom008Dataset from './custom-ec94f752-14ac-4013-ae6b-20daf4005956.json';

export const PROJECT_GESTURE_LIBRARY_DATASETS: GestureTrainingDataset[] = [
  {
    ...(custom001Dataset as GestureTrainingDataset),
    source: 'seed',
  },
  {
    ...(custom002Dataset as GestureTrainingDataset),
    source: 'seed',
  },
  {
    ...(custom003Dataset as GestureTrainingDataset),
    source: 'seed',
  },
  {
    ...(custom004Dataset as GestureTrainingDataset),
    source: 'seed',
  },
  {
    ...(custom005Dataset as GestureTrainingDataset),
    source: 'seed',
  },
  {
    ...(custom006Dataset as GestureTrainingDataset),
    source: 'seed',
  },
  {
    ...(custom007Dataset as GestureTrainingDataset),
    source: 'seed',
  },
  {
    ...(custom008Dataset as GestureTrainingDataset),
    source: 'seed',
  },
];

const duplicateGestureIds = PROJECT_GESTURE_LIBRARY_DATASETS
  .map((dataset) => dataset.gestureId)
  .filter((gestureId, index, gestureIds) => gestureIds.indexOf(gestureId) !== index);

if (duplicateGestureIds.length > 0) {
  throw new Error(`项目手势库存在重复 gestureId：${[...new Set(duplicateGestureIds)].join(', ')}`);
}
