import { computed, Injectable, signal } from '@angular/core';

import { DEFAULT_CAMERAS } from '../constants/camera.constants';
import { CameraStatus } from '../models/camera-status.model';
import { CameraViewModel } from '../models/camera.model';

function createInitialStatus(): Record<string, CameraStatus> {
  return DEFAULT_CAMERAS.reduce<Record<string, CameraStatus>>((statuses, camera) => {
    statuses[camera.id] = 'offline';
    return statuses;
  }, {});
}

@Injectable({ providedIn: 'root' })
export class CameraStateService {
  private readonly statusesById = signal<Record<string, CameraStatus>>(createInitialStatus());

  readonly cameras = computed<readonly CameraViewModel[]>(() => {
    const statuses = this.statusesById();

    return DEFAULT_CAMERAS.map((camera) => ({
      ...camera,
      status: statuses[camera.id] ?? 'offline',
    }));
  });

  readonly totalCameras = computed(() => this.cameras().length);
  readonly onlineTotal = computed(
    () => this.cameras().filter((camera) => camera.status === 'online').length,
  );

  setCameraStatus(cameraId: string, status: CameraStatus): void {
    this.statusesById.update((statuses) => {
      if (statuses[cameraId] === status) {
        return statuses;
      }

      return {
        ...statuses,
        [cameraId]: status,
      };
    });
  }

  setCameraOnline(cameraId: string, online: boolean): void {
    this.setCameraStatus(cameraId, online ? 'online' : 'offline');
  }
}
