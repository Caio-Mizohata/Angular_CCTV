import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { retry, Subscription, throwError, timer } from 'rxjs';
import { CAMERA_CANVAS_HEIGHT, CAMERA_CANVAS_WIDTH } from '../../../../core/constants/camera.constants';
import {
  WEBSOCKET_MAX_RECONNECT_ATTEMPTS,
  WEBSOCKET_MAX_RECONNECT_DELAY_MS,
  WEBSOCKET_RECONNECT_DELAY_MS,
} from '../../../../core/constants/websocket.constants';
import { CameraViewModel } from '../../../../core/models/camera.model';
import { CameraStateService } from '../../../../core/services/camera-state.service';
import { CameraStreamError, CameraStreamService } from '../../../../core/services/camera-stream.service';

export type CameraCardVariant = 'grid' | 'featured' | 'compact';

interface CameraStreamConfig {
  readonly cameraId: string;
  readonly streamEnabled: boolean;
}

@Component({
  selector: 'app-camera-card',
  templateUrl: './camera-card.component.html',
  styleUrl: './camera-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.online]': 'camera().status === "online"',
    '[class.offline]': 'camera().status === "offline"',
    '[class.focused]': 'isFocused()',
    '[class.compact]': 'variant() === "compact"',
    '[class.featured]': 'variant() === "featured"',
    '[attr.role]': '"button"',
    '[attr.tabindex]': '0',
    '[attr.aria-pressed]': 'isFocused()',
    '[attr.aria-label]': 'camera().label + ", " + camera().zone + ", " + statusLabel()',
    '(click)': 'selectCamera()',
    '(keydown.enter)': 'selectCamera()',
    '(keydown.space)': 'selectCameraFromKeyboard($event)',
  },
})
export class CameraCardComponent {
  private readonly cameraStream = inject(CameraStreamService);
  private readonly cameraState = inject(CameraStateService);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('videoCanvas');
  private readonly connectionFeedback = signal<string | null>(null);

  readonly camera = input.required<CameraViewModel>();
  readonly variant = input<CameraCardVariant>('grid');
  readonly isFocused = input(false);
  readonly selected = output<string>();
  readonly canvasWidth = CAMERA_CANVAS_WIDTH;
  readonly canvasHeight = CAMERA_CANVAS_HEIGHT;
  readonly statusLabel = computed(() =>
    !this.camera().streamEnabled
      ? 'Inativa'
      : this.camera().status === 'online'
        ? 'Ao vivo'
        : 'Sem sinal',
  );
  readonly offlineMessage = computed(() => {
    if (!this.camera().streamEnabled) {
      return 'Câmera inativa';
    }

    return this.connectionFeedback() ?? 'Aguardando vídeo';
  });
  private readonly streamConfig = computed<CameraStreamConfig>(
    () => ({
      cameraId: this.camera().id,
      streamEnabled: this.camera().streamEnabled,
    }),
    {
      equal: (previous, current) =>
        previous.cameraId === current.cameraId && previous.streamEnabled === current.streamEnabled,
    },
  );

  constructor() {
    effect((onCleanup) => {
      const canvasElement = this.canvas().nativeElement;
      const { cameraId, streamEnabled } = this.streamConfig();
      let active = true;
      let renderingFrame = false;
      let subscription: Subscription | null = null;

      if (!streamEnabled) {
        this.cameraState.setCameraOnline(cameraId, false);
        this.connectionFeedback.set('Câmera inativa');
        this.clearCanvas(canvasElement);
        return;
      }

      this.connectionFeedback.set('Conectando...');
      this.clearCanvas(canvasElement);
      subscription = this.cameraStream
        .connect(cameraId)
        .pipe(
          retry({
            count: WEBSOCKET_MAX_RECONNECT_ATTEMPTS,
            delay: (error: unknown, retryCount) => {
              if (this.shouldStopRetrying(error)) {
                return throwError(() => error);
              }

              const delayMs = this.getReconnectDelay(retryCount);
              this.markReconnecting(cameraId, retryCount);
              return timer(delayMs);
            },
          }),
        )
        .subscribe({
          next: (frame) => {
            if (renderingFrame) {
              return;
            }

            renderingFrame = true;
            void this.renderFrame(cameraId, frame, () => active).finally(() => {
              renderingFrame = false;
            });
          },
          error: () => {
            this.cameraState.setCameraOnline(cameraId, false);
            this.connectionFeedback.set('Sem sinal');
            this.clearCanvas(canvasElement);
          },
          complete: () => {
            this.cameraState.setCameraOnline(cameraId, false);
            this.connectionFeedback.set('Sem sinal');
            this.clearCanvas(canvasElement);
          },
        });

      onCleanup(() => {
        active = false;
        subscription?.unsubscribe();
      });
    });
  }

  private async renderFrame(cameraId: string, frame: Blob, isActive: () => boolean): Promise<void> {
    const canvas = this.canvas().nativeElement;
    const context = this.getContext(canvas);

    if (!context || !isActive()) {
      return;
    }

    try {
      const bitmap = await createImageBitmap(frame);
      if (!isActive()) {
        bitmap.close();
        return;
      }

      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      this.connectionFeedback.set(null);
      this.cameraState.setCameraOnline(cameraId, true);
    } catch {
      this.cameraState.setCameraOnline(cameraId, false);
      this.connectionFeedback.set('Sem vídeo');
      this.clearCanvas(canvas);
    }
  }

  private getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
    return canvas.getContext('2d', { alpha: false });
  }

  private clearCanvas(canvas: HTMLCanvasElement): void {
    const context = this.getContext(canvas);
    if (!context) {
      return;
    }

    context.fillStyle = '#05080d';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  private markReconnecting(cameraId: string, retryCount: number): void {
    this.cameraState.setCameraOnline(cameraId, false);
    this.connectionFeedback.set(`Reconectando ${retryCount}/${WEBSOCKET_MAX_RECONNECT_ATTEMPTS}`);
  }

  private shouldStopRetrying(error: unknown): boolean {
    return error instanceof CameraStreamError && error.code === 1008;
  }

  private getReconnectDelay(retryCount: number): number {
    return Math.min(
      WEBSOCKET_RECONNECT_DELAY_MS * 2 ** Math.max(0, retryCount - 1),
      WEBSOCKET_MAX_RECONNECT_DELAY_MS,
    );
  }

  selectCamera(): void {
    this.selected.emit(this.camera().id);
  }

  selectCameraFromKeyboard(event: Event): void {
    event.preventDefault();
    this.selectCamera();
  }
}
