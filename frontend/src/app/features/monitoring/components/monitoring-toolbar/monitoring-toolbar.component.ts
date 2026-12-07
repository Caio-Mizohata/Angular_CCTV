import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { LayoutMode } from '../../../../core/models/layout-mode.model';
import { LayoutService } from '../../../../core/services/layout.service';
import { CameraSettingsComponent } from '../camera-settings/camera-settings.component';

interface LayoutOption {
  readonly mode: LayoutMode;
  readonly label: string;
  readonly iconClass: string;
}

@Component({
  selector: 'app-monitoring-toolbar',
  imports: [CameraSettingsComponent],
  templateUrl: './monitoring-toolbar.component.html',
  styleUrl: './monitoring-toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonitoringToolbarComponent {
  private readonly layout = inject(LayoutService);

  readonly layoutMode = this.layout.layoutMode;
  readonly options: readonly LayoutOption[] = [
    { mode: 'grid-2x2', label: 'Grade', iconClass: 'grid-icon' },
    { mode: 'focus-1x1', label: 'Foco', iconClass: 'focus-icon' },
  ];

  setLayoutMode(mode: LayoutMode): void {
    this.layout.setLayoutMode(mode);
  }
}
