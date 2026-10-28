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
  private readonly layoutService = inject(LayoutService);

  readonly cameras = this.cameraState.cameras;
  readonly layoutMode = this.layoutService.layoutMode;
  readonly isFocusMode = computed(() => this.layoutMode() === 'focus-1x1');
  readonly focusedCameraId = this.layoutService.focusedCameraId;

  cardVariant(cameraId: string): CameraCardVariant {
    if (!this.isFocusMode()) {
      return 'grid';
    }

    return cameraId === this.focusedCameraId() ? 'featured' : 'compact';
  }

  focusCamera(cameraId: string): void {
    this.layoutService.focusCamera(cameraId);
  }
}
