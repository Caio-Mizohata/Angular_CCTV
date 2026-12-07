import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { CameraConfigService } from '../../../../core/services/camera-config.service';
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
  private readonly config = inject(CameraConfigService);

  readonly cameras = this.cameraState.cameras;
  readonly listState = this.config.state;
  readonly focusedCameraId = this.layout.focusedCameraId;
  readonly isFocusMode = computed(() => this.layout.layoutMode() === 'focus-1x1');
  readonly compactCount = computed(() => Math.max(this.cameras().length - 1, 0));

  cardVariant(cameraId: string): CameraCardVariant {
    if (!this.isFocusMode()) {
      return 'grid';
    }

    return cameraId === this.focusedCameraId() ? 'featured' : 'compact';
  }

  reload(): void {
    void this.config.reload();
  }

  focusCamera(cameraId: string): void {
    this.layout.focusCamera(cameraId);
  }

  renameCamera(cameraId: string, label: string): void {
    this.cameraState.setCameraLabel(cameraId, label);
  }
}
