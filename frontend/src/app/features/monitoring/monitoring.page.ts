import { ChangeDetectionStrategy, Component } from '@angular/core';

import { CameraGridComponent } from './components/camera-grid/camera-grid.component';
import { CommandHeaderComponent } from './components/command-header/command-header.component';
import { MonitoringToolbarComponent } from './components/monitoring-toolbar/monitoring-toolbar.component';

@Component({
  selector: 'app-monitoring-page',
  imports: [CommandHeaderComponent, MonitoringToolbarComponent, CameraGridComponent],
  templateUrl: './monitoring.page.html',
  styleUrl: './monitoring.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonitoringPage {}
