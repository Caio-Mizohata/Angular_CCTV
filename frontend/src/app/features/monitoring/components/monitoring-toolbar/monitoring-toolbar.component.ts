import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { LayoutMode } from '../../../../core/models/layout-mode.model';
import { LayoutService } from '../../../../core/services/layout.service';

@Component({
  selector: 'app-monitoring-toolbar',
  templateUrl: './monitoring-toolbar.component.html',
  styleUrl: './monitoring-toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonitoringToolbarComponent {
  private readonly layoutService = inject(LayoutService);

  readonly layoutMode = this.layoutService.layoutMode;

  setLayoutMode(mode: LayoutMode): void {
    this.layoutService.setLayoutMode(mode);
  }
}
