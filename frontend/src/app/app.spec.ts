import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { App } from './app';
import { routes } from './app.routes';
import { CameraConfigService } from './core/services/camera-config.service';
import { CameraStateService } from './core/services/camera-state.service';
import { CameraStreamService } from './core/services/camera-stream.service';
import { LayoutService } from './core/services/layout.service';
import { CameraGridComponent } from './features/monitoring/components/camera-grid/camera-grid.component';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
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

  /** Responde a carga inicial do CameraConfigService com `count` câmeras e devolve os ids. */
  async function addCameras(count: number, disabled: number[] = []): Promise<string[]> {
    TestBed.inject(CameraConfigService);
    const ids = Array.from({ length: count }, (_, i) => `cam-${i + 1}`);
    TestBed.inject(HttpTestingController)
      .expectOne('http://localhost:8000/api/cameras')
      .flush(ids.map((id, i) => ({ id, label: id, url: `rtsp://10.0.0.${i + 1}/1`, streamEnabled: !disabled.includes(i), urlRevision: 0 })));
    await new Promise((resolve) => setTimeout(resolve));
    return ids;
  }

  it('should track camera online state in CameraStateService', async () => {
    const [id] = await addCameras(1);
    const state = TestBed.inject(CameraStateService);
    expect(state.onlineTotal()).toBe(0);

    state.setCameraOnline(id, true);
    expect(state.onlineTotal()).toBe(1);
    expect(state.cameras().find((c) => c.id === id)?.status).toBe('online');

    state.setCameraOnline(id, false);
    expect(state.onlineTotal()).toBe(0);
  });

  it('should switch layout mode and focused camera in LayoutService', async () => {
    const ids = await addCameras(2);
    const layout = TestBed.inject(LayoutService);
    expect(layout.layoutMode()).toBe('grid-2x2');
    expect(layout.focusedCameraId()).toBe(ids[0]);

    layout.setLayoutMode('focus-1x1');
    layout.focusCamera(ids[1]);

    expect(layout.layoutMode()).toBe('focus-1x1');
    expect(layout.focusedCameraId()).toBe(ids[1]);

    // Câmera focada removida: o foco volta para a primeira.
    const removed = TestBed.inject(CameraConfigService).removeCamera(ids[1]);
    TestBed.inject(HttpTestingController).expectOne({ method: 'DELETE' }).flush(null, { status: 204, statusText: 'No Content' });
    await removed;
    expect(layout.focusedCameraId()).toBe(ids[0]);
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

    const ids = await addCameras(3, [2]);
    const fixture = TestBed.createComponent(CameraGridComponent);
    const layout = TestBed.inject(LayoutService);
    await fixture.whenStable();

    const totalCameras = 3;
    const enabledCameras = 2;

    const initialCards = Array.from(fixture.nativeElement.querySelectorAll('app-camera-card'));
    expect(initialCards.length).toBe(totalCameras);
    expect(connectCalls).toBe(enabledCameras); // Cada câmera com stream ativo conecta uma vez

    // Switch to focus mode and focus the second camera
    layout.setLayoutMode('focus-1x1');
    layout.focusCamera(ids[1]);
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
