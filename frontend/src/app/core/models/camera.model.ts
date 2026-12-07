import { CameraStatus } from './camera-status.model';

/** Câmera como a API devolve. */
export interface CameraConfig {
  readonly id: string;
  readonly label: string;
  /** Senha mascarada (****). */
  readonly url: string;
  readonly streamEnabled: boolean;
  /** Muda ao trocar a URL; o card reconecta. */
  readonly urlRevision: number;
}

export interface CameraViewModel extends CameraConfig {
  readonly status: CameraStatus;
}

export interface NewCamera {
  readonly label: string;
  readonly url: string;
  readonly streamEnabled?: boolean;
}
