import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { exhaustMap } from 'rxjs';

import { CAMERA_CANVAS_HEIGHT, CAMERA_CANVAS_WIDTH, CAMERA_LABEL_MAX_LENGTH } from '../../../../core/constants/camera.constants';
import { WEBSOCKET_MAX_RECONNECT_ATTEMPTS } from '../../../../core/constants/websocket.constants';
import { CameraViewModel } from '../../../../core/models/camera.model';
import { CameraAudioPlaybackService } from '../../../../core/services/camera-audio-playback.service';
import { CameraAudioStreamService } from '../../../../core/services/camera-audio-stream.service';
import { CameraStateService } from '../../../../core/services/camera-state.service';
import { CameraStreamService, reconnectWithBackoff } from '../../../../core/services/camera-stream.service';

export type CameraCardVariant = 'grid' | 'featured' | 'compact';

const CANVAS_BACKGROUND = '#05080d';

/** Decodifica o JPEG; `null` se o quadro vier corrompido (não derruba a conexão). */
function decodeFrame(frame: Blob): Promise<ImageBitmap | null> {
  return createImageBitmap(frame).catch(() => null);
}

@Component({
  selector: 'app-camera-card',
  templateUrl: './camera-card.component.html',
  styleUrl: './camera-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'group',
    tabindex: '0',
    '[class.online]': 'isOnline()',
    '[class.offline]': '!isOnline()',
    '[class.focused]': 'isFocused()',
    '[class.compact]': 'variant() === "compact"',
    '[class.featured]': 'variant() === "featured"',
    '[class.fullscreen]': 'isFullscreen()',
    '[attr.aria-label]': 'camera().label + ", " + statusLabel()',
    '(click)': 'select($event)',
    '(keydown.enter)': 'select($event)',
    '(keydown.space)': 'select($event)',
    '(document:fullscreenchange)': 'syncFullscreen()',
    '(document:keydown.escape)': 'exitFallbackFullscreen()',
  },
})
export class CameraCardComponent {
  private readonly doc = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cameraStream = inject(CameraStreamService);
  private readonly cameraState = inject(CameraStateService);
  private readonly audioStream = inject(CameraAudioStreamService);
  private readonly audioPlayback = inject(CameraAudioPlaybackService);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('videoCanvas');

  readonly camera = input.required<CameraViewModel>();
  readonly variant = input<CameraCardVariant>('grid');
  readonly isFocused = input(false);
  readonly selected = output<string>();
  readonly labelChange = output<string>();

  readonly labelMaxLength = CAMERA_LABEL_MAX_LENGTH;
  readonly canvasWidth = CAMERA_CANVAS_WIDTH;
  readonly canvasHeight = CAMERA_CANVAS_HEIGHT;

  // Sinais primitivos: só mudam quando o valor muda, então o status online/offline não reinicia as conexões.
  private readonly cameraId = computed(() => this.camera().id);
  private readonly urlRevision = computed(() => this.camera().urlRevision);
  readonly streamEnabled = computed(() => this.camera().streamEnabled);
  readonly isOnline = computed(() => this.camera().status === 'online');

  // Incrementado pelo botão "Reconectar": reinicia a conexão desta câmera.
  private readonly connectionAttempt = signal(0);
  private readonly connectionFeedback = signal<string | null>(null);

  readonly statusLabel = computed(() => {
    if (!this.streamEnabled()) return 'Inativa';
    return this.isOnline() ? 'Ao vivo' : 'Sem sinal';
  });
  readonly offlineMessage = computed(() =>
    this.streamEnabled() ? (this.connectionFeedback() ?? 'Aguardando vídeo') : 'Câmera inativa',
  );

  readonly audioActive = computed(() => this.audioPlayback.activeCameraId() === this.cameraId());
  readonly audioUnavailable = signal(false);
  readonly audioLabel = computed(() => {
    if (this.audioUnavailable()) return 'Sem áudio';
    return this.audioActive() ? 'Mutar' : 'Ativar som';
  });
  readonly audioAriaLabel = computed(() => `${this.audioActive() ? 'Mutar som' : 'Ativar som'} da ${this.camera().label}`);

  private readonly nativeFullscreen = signal(false);
  private readonly fallbackFullscreen = signal(false);
  readonly isFullscreen = computed(() => this.nativeFullscreen() || this.fallbackFullscreen());
  readonly fullscreenLabel = computed(() => (this.isFullscreen() ? 'Sair' : 'Tela cheia'));
  readonly fullscreenAriaLabel = computed(() =>
    this.isFullscreen() ? `Sair da tela cheia da ${this.camera().label}` : `Abrir ${this.camera().label} em tela cheia`,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.audioPlayback.release(this.cameraId());
      if (this.doc.fullscreenElement === this.host.nativeElement) {
        void this.doc.exitFullscreen().catch(() => {});
      }
    });

    // Vídeo: reconecta ao mudar id, URL, ativação ou ao clicar em Reconectar.
    effect((onCleanup) => {
      const cameraId = this.cameraId();
      this.urlRevision();
      this.connectionAttempt();

      if (!this.streamEnabled()) {
        this.showOffline(cameraId, 'Câmera inativa');
        return;
      }

      this.showOffline(cameraId, 'Conectando...');
      const subscription = this.cameraStream
        .connect(cameraId)
        .pipe(
          reconnectWithBackoff((attempt) => this.showOffline(cameraId, `Reconectando ${attempt}/${WEBSOCKET_MAX_RECONNECT_ATTEMPTS}`)),
          // Descarta os quadros que chegam enquanto o anterior ainda está sendo decodificado.
          exhaustMap(decodeFrame),
        )
        .subscribe({
          next: (bitmap) => (bitmap ? this.showFrame(cameraId, bitmap) : this.showOffline(cameraId, 'Sem vídeo')),
          error: () => this.showOffline(cameraId, 'Sem sinal'),
          complete: () => this.showOffline(cameraId, 'Sem sinal'),
        });

      onCleanup(() => subscription.unsubscribe());
    });

    // Áudio: conectado só enquanto esta câmera é a ativa; ao silenciar ou trocar, a conexão é fechada.
    effect((onCleanup) => {
      if (!this.audioActive()) {
        return;
      }

      const cameraId = this.cameraId();
      this.urlRevision();
      const endAudio = () => {
        this.audioPlayback.release(cameraId);
        this.audioUnavailable.set(true);
      };
      const subscription = this.audioStream.connect(cameraId).subscribe({
        next: (chunk) => this.audioPlayback.push(cameraId, chunk),
        error: endAudio,
        complete: endAudio,
      });

      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** Clique/Enter/Espaço no card o seleciona; os controles internos (nome, som, reconectar) não. */
  select(event: Event): void {
    if ((event.target as Element).closest('input, button')) {
      return;
    }

    event.preventDefault();
    this.selected.emit(this.cameraId());
  }

  commitLabel(event: Event): void {
    const input = event.target as HTMLInputElement;
    const label = input.value.trim();
    // Nome vazio: restaura o atual.
    if (label) {
      this.labelChange.emit(label);
    }
    input.value = label || this.camera().label;
  }

  reconnect(): void {
    this.connectionAttempt.update((attempt) => attempt + 1);
  }

  toggleAudio(): void {
    const cameraId = this.cameraId();
    if (this.audioActive()) {
      this.audioPlayback.release(cameraId);
      return;
    }

    this.audioUnavailable.set(!this.audioPlayback.activate(cameraId));
  }

  toggleFullscreen(): void {
    const hostElement = this.host.nativeElement;

    if (this.isFullscreen()) {
      if (this.doc.fullscreenElement === hostElement && typeof this.doc.exitFullscreen === 'function') {
        void this.doc.exitFullscreen().catch(() => {});
      }
      this.nativeFullscreen.set(false);
      this.fallbackFullscreen.set(false);
      return;
    }

    if (typeof hostElement.requestFullscreen === 'function') {
      void hostElement
        .requestFullscreen()
        .then(() => this.nativeFullscreen.set(true))
        .catch(() => this.fallbackFullscreen.set(true));
      return;
    }

    this.fallbackFullscreen.set(true);
  }

  syncFullscreen(): void {
    this.nativeFullscreen.set(this.doc.fullscreenElement === this.host.nativeElement);
  }

  exitFallbackFullscreen(): void {
    if (this.fallbackFullscreen()) {
      this.fallbackFullscreen.set(false);
    }
  }

  private showFrame(cameraId: string, bitmap: ImageBitmap): void {
    this.paint(bitmap);
    this.connectionFeedback.set(null);
    this.cameraState.setCameraOnline(cameraId, true);
  }

  private showOffline(cameraId: string, feedback: string): void {
    this.paint(null);
    this.connectionFeedback.set(feedback);
    this.cameraState.setCameraOnline(cameraId, false);
  }

  /** Desenha o quadro (e libera sua memória) ou, com `null`, limpa o canvas. */
  private paint(bitmap: ImageBitmap | null): void {
    const canvas = this.canvas().nativeElement;
    const context = canvas.getContext('2d', { alpha: false });

    if (context && bitmap) {
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    } else if (context) {
      context.fillStyle = CANVAS_BACKGROUND;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    bitmap?.close();
  }
}
