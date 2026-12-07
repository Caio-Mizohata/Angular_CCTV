import { computed, inject, Injectable, signal } from '@angular/core';

import { LayoutMode } from '../models/layout-mode.model';
import { CameraConfigService } from './camera-config.service';

@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly cameras = inject(CameraConfigService).cameras;
  private readonly currentLayoutMode = signal<LayoutMode>('grid-2x2');
  private readonly selectedCameraId = signal<string | null>(null);

  readonly layoutMode = this.currentLayoutMode.asReadonly();
  // Sem seleção válida, foca a primeira câmera.
  readonly focusedCameraId = computed(() => {
    const cameras = this.cameras();
    const selected = this.selectedCameraId();
    return cameras.some((camera) => camera.id === selected) ? selected : (cameras[0]?.id ?? null);
  });

  setLayoutMode(mode: LayoutMode): void {
    this.currentLayoutMode.set(mode);
  }

  focusCamera(cameraId: string): void {
    this.selectedCameraId.set(cameraId);
  }
}
