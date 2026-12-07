import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { CameraStateService } from '../../../../core/services/camera-state.service';
import { LayoutService } from '../../../../core/services/layout.service';
import { CameraCardComponent, CameraCardVariant } from '../camera-card/camera-card.component';

@Component({
  selector: 'app-camera-grid',
  imports: [CameraCardComponent],
  templateUrl: './camera-grid.component.html',
  styleUrl: './camera-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-focus]': 'isFocusMode()' },
})
export class CameraGridComponent {
  private readonly cameraState = inject(CameraStateService);
  private readonly layout = inject(LayoutService);

  readonly cameras = this.cameraState.cameras;
  readonly focusedCameraId = this.layout.focusedCameraId;
  readonly isFocusMode = computed(() => this.layout.layoutMode() === 'focus-1x1');

  cardVariant(cameraId: string): CameraCardVariant {
    if (!this.isFocusMode()) {
      return 'grid';
    }

    return cameraId === this.focusedCameraId() ? 'featured' : 'compact';
  }

  focusCamera(cameraId: string): void {
    this.layout.focusCamera(cameraId);
  }

  renameCamera(cameraId: string, label: string): void {
    this.cameraState.setCameraLabel(cameraId, label);
  }
}
