import { CameraStatus } from './camera-status.model';

export interface CameraDefinition {
  readonly id: string;
  readonly zone: string;
  readonly streamEnabled: boolean;
}

export interface CameraViewModel extends CameraDefinition {
  readonly label: string;
  readonly status: CameraStatus;
}
