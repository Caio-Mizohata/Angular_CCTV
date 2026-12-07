import { CameraDefinition } from '../models/camera.model';

export const CAMERA_CANVAS_WIDTH: number = 640;
export const CAMERA_CANVAS_HEIGHT: number = 360;
export const CAMERA_LABEL_MAX_LENGTH: number = 40;

export const DEFAULT_CAMERAS: readonly CameraDefinition[] = [
  {
    id: '1',
    zone: '',
    streamEnabled: true,
  },
  {
    id: '2',
    zone: '',
    streamEnabled: true,
  },
  {
    id: '3',
    zone: '',
    streamEnabled: true,
  },
  {
    id: '4',
    zone: '',
    streamEnabled: true,
  },
  {
    id: '5',
    zone: '',
    streamEnabled: true,
  },
  {
    id: '6',
    zone: '',
    streamEnabled: true,
  },
  {
    id: '7',
    zone: 'caixa-central',
    streamEnabled: true,
  }
];
