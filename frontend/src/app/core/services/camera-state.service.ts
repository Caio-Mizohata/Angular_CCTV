import { computed, inject, Injectable, signal } from '@angular/core';

import { CameraStatus } from '../models/camera-status.model';
import { CameraViewModel } from '../models/camera.model';
import { CameraConfigService } from './camera-config.service';

@Injectable({ providedIn: 'root' })
export class CameraStateService {
  private readonly config = inject(CameraConfigService);
  // Câmera sem entrada é considerada offline.
  private readonly statusesById = signal<Readonly<Record<string, CameraStatus>>>({});

  readonly cameras = computed<readonly CameraViewModel[]>(() => {
    const statuses = this.statusesById();

    return this.config.cameras().map((camera) => ({
      ...camera,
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

  /** Falha ao salvar é ignorada; mantém o nome anterior. */
  setCameraLabel(cameraId: string, label: string): void {
    this.config.setLabel(cameraId, label).catch(() => undefined);
  }
}
