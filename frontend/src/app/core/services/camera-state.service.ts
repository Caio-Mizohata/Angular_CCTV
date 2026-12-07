import { computed, Injectable, signal } from '@angular/core';

import { CAMERA_LABEL_MAX_LENGTH, DEFAULT_CAMERAS } from '../constants/camera.constants';
import { CameraStatus } from '../models/camera-status.model';
import { CameraViewModel } from '../models/camera.model';

/** Nome exibido quando o usuário ainda não definiu um. */
export function defaultCameraLabel(cameraId: string): string {
  return `Camera ${cameraId.padStart(2, '0')}`;
}

@Injectable({ providedIn: 'root' })
export class CameraStateService {
  // Câmera sem entrada é considerada offline.
  private readonly statusesById = signal<Readonly<Record<string, CameraStatus>>>({});
  // Nomes editados pelo usuário. Ficam apenas em memória: somem ao reiniciar a aplicação.
  private readonly labelsById = signal<Readonly<Record<string, string>>>({});

  readonly cameras = computed<readonly CameraViewModel[]>(() => {
    const statuses = this.statusesById();
    const labels = this.labelsById();

    return DEFAULT_CAMERAS.map((camera) => ({
      ...camera,
      label: labels[camera.id] ?? defaultCameraLabel(camera.id),
      status: statuses[camera.id] ?? 'offline',
    }));
  });

  readonly totalCameras = computed(() => this.cameras().length);
  readonly onlineTotal = computed(() => this.cameras().filter((camera) => camera.status === 'online').length);

  setCameraOnline(cameraId: string, online: boolean): void {
    this.setCameraStatus(cameraId, online ? 'online' : 'offline');
  }

  setCameraStatus(cameraId: string, status: CameraStatus): void {
    // Devolver o mesmo objeto evita recalcular `cameras` a cada quadro recebido.
    this.statusesById.update((statuses) =>
      statuses[cameraId] === status ? statuses : { ...statuses, [cameraId]: status },
    );
  }

  /** Nome vazio (após trim) remove o nome salvo e volta ao padrão. */
  setCameraLabel(cameraId: string, label: string): void {
    const normalized = label.trim().slice(0, CAMERA_LABEL_MAX_LENGTH);

    this.labelsById.update((labels) => {
      if ((labels[cameraId] ?? '') === normalized) {
        return labels;
      }

      const { [cameraId]: _removed, ...others } = labels;
      return normalized ? { ...others, [cameraId]: normalized } : others;
    });
  }
}
