import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { App } from './app';
import { routes } from './app.routes';
import { DEFAULT_CAMERAS } from './core/constants/camera.constants';
import { CameraStateService } from './core/services/camera-state.service';
import { CameraStreamService } from './core/services/camera-stream.service';
import { LayoutService } from './core/services/layout.service';
import { CameraGridComponent } from './features/monitoring/components/camera-grid/camera-grid.component';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    });
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render router-outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });

  it('should track camera online state in CameraStateService', () => {
    const state = TestBed.inject(CameraStateService);
    expect(state.onlineTotal()).toBe(0);

    state.setCameraOnline('1', true);
    expect(state.onlineTotal()).toBe(1);
    expect(state.cameras().find((c) => c.id === '1')?.status).toBe('online');

    state.setCameraOnline('1', false);
    expect(state.onlineTotal()).toBe(0);
  });

  it('should switch layout mode and focused camera in LayoutService', () => {
    const layout = TestBed.inject(LayoutService);
    expect(layout.layoutMode()).toBe('grid-2x2');

    layout.setLayoutMode('focus-1x1');
    layout.focusCamera('2');

    expect(layout.layoutMode()).toBe('focus-1x1');
    expect(layout.focusedCameraId()).toBe('2');
  });

  it('should preserve CameraCardComponent instances when switching between grid and focus modes', async () => {
    let connectCalls = 0;
    TestBed.overrideProvider(CameraStreamService, {
      useValue: {
        connect: () => {
          connectCalls++;
          return NEVER;
        },
      },
    });

    const fixture = TestBed.createComponent(CameraGridComponent);
    const layout = TestBed.inject(LayoutService);
    await fixture.whenStable();

    const totalCameras = DEFAULT_CAMERAS.length;
    const enabledCameras = DEFAULT_CAMERAS.filter((camera) => camera.streamEnabled).length;

    const initialCards = Array.from(fixture.nativeElement.querySelectorAll('app-camera-card'));
    expect(initialCards.length).toBe(totalCameras);
    expect(connectCalls).toBe(enabledCameras); // Cada câmera com stream ativo conecta uma vez

    // Switch to focus mode and focus camera 2
    layout.setLayoutMode('focus-1x1');
    layout.focusCamera('2');
    await fixture.whenStable();

    const afterFocusCards = Array.from(fixture.nativeElement.querySelectorAll('app-camera-card'));
    expect(afterFocusCards.length).toBe(totalCameras);
    // Exact same DOM nodes and no extra WebSocket reconnections
    expect(afterFocusCards[0]).toBe(initialCards[0]);
    expect(afterFocusCards[1]).toBe(initialCards[1]);
    expect(connectCalls).toBe(enabledCameras);
    expect((afterFocusCards[1] as HTMLElement).classList.contains('featured')).toBe(true);
    expect((afterFocusCards[0] as HTMLElement).classList.contains('compact')).toBe(true);
  });
});
