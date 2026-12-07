import { Injectable, signal } from '@angular/core';

import { AUDIO_CAPACITY_SECONDS, AUDIO_PREBUFFER_SECONDS, AUDIO_SAMPLE_RATE, AUDIO_TARGET_BUFFER_SECONDS } from '../constants/audio.constants';
import { PCM_PLAYER_PROCESSOR_NAME, PCM_PLAYER_WORKLET_SOURCE } from './pcm-player.worklet';

/**
 * Reproduz o áudio de uma única câmera por vez.
 * Ativar o som de uma câmera silencia a anterior, evitando misturar áudios de URLs diferentes.
 */
@Injectable({ providedIn: 'root' })
export class CameraAudioPlaybackService {
  private readonly activeId = signal<string | null>(null);
  private context: AudioContext | null = null;
  private player: AudioWorkletNode | null = null;

  readonly activeCameraId = this.activeId.asReadonly();

  /** Chamar a partir de um gesto do usuário: navegadores só liberam o áudio após interação. */
  activate(cameraId: string): boolean {
    if (typeof AudioContext === 'undefined' || typeof AudioWorkletNode === 'undefined') {
      return false;
    }

    const context = this.ensureContext();
    void context.resume();
    this.resetPlayer();
    this.activeId.set(cameraId);
    return true;
  }

  release(cameraId: string): void {
    if (this.activeId() !== cameraId) {
      return;
    }

    this.activeId.set(null);
    this.resetPlayer();
  }

  push(cameraId: string, pcm: ArrayBuffer): void {
    if (this.activeId() !== cameraId || !this.player) {
      return;
    }

    // Transfere o buffer para a thread de áudio, sem cópia.
    this.player.port.postMessage(pcm, [pcm]);
  }

  private ensureContext(): AudioContext {
    if (this.context) {
      return this.context;
    }

    const context = new AudioContext();
    this.context = context;

    createPcmPlayer(context)
      .then((player) => (this.player = player))
      .catch(() => {
        // Sem worklet não há como tocar: encerra e permite nova tentativa no próximo clique.
        this.activeId.set(null);
        this.context = null;
        void context.close();
      });

    return context;
  }

  private resetPlayer(): void {
    this.player?.port.postMessage('reset');
  }
}

/** Carrega o worklet via Blob URL e cria o nó já conectado à saída de áudio. */
async function createPcmPlayer(context: AudioContext): Promise<AudioWorkletNode> {
  const moduleUrl = URL.createObjectURL(new Blob([PCM_PLAYER_WORKLET_SOURCE], { type: 'text/javascript' }));
  try {
    await context.audioWorklet.addModule(moduleUrl);
  } finally {
    URL.revokeObjectURL(moduleUrl);
  }

  const player = new AudioWorkletNode(context, PCM_PLAYER_PROCESSOR_NAME, {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    processorOptions: {
      inputRate: AUDIO_SAMPLE_RATE,
      targetSeconds: AUDIO_TARGET_BUFFER_SECONDS,
      prebufferSeconds: AUDIO_PREBUFFER_SECONDS,
      capacitySeconds: AUDIO_CAPACITY_SECONDS,
    },
  });
  player.connect(context.destination);
  return player;
}
