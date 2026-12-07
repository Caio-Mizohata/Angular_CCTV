import { Injectable, signal } from '@angular/core';

import { AUDIO_CAPACITY_SECONDS, AUDIO_PREBUFFER_SECONDS, AUDIO_SAMPLE_RATE, AUDIO_TARGET_BUFFER_SECONDS } from '../constants/audio.constants';
import { PCM_PLAYER_PROCESSOR_NAME, PCM_PLAYER_WORKLET_SOURCE } from './pcm-player.worklet';

interface PcmAudioSink {
  push(pcm: ArrayBuffer): void;
  reset(): void;
}

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  const scope = globalThis as typeof globalThis & { webkitAudioContext?: AudioContextConstructor };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

/**
 * Reproduz o áudio de uma única câmera por vez.
 * Ativar o som de uma câmera silencia a anterior, evitando misturar áudios de URLs diferentes.
 */
@Injectable({ providedIn: 'root' })
export class CameraAudioPlaybackService {
  private readonly activeId = signal<string | null>(null);
  private context: AudioContext | null = null;
  private sink: PcmAudioSink | null = null;

  readonly activeCameraId = this.activeId.asReadonly();

  /** Chamar a partir de um gesto do usuário: navegadores só liberam o áudio após interação. */
  activate(cameraId: string): boolean {
    const AudioContextCtor = getAudioContextConstructor();
    if (!AudioContextCtor) {
      return false;
    }

    const context = this.ensureContext(AudioContextCtor);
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
    if (this.activeId() !== cameraId || !this.sink) {
      return;
    }

    this.sink.push(pcm);
  }

  private ensureContext(AudioContextCtor: AudioContextConstructor): AudioContext {
    if (this.context) {
      return this.context;
    }

    const context = new AudioContextCtor();
    this.context = context;

    // AudioWorklet exige Secure Context (HTTPS ou localhost). Em HTTP na rede local (celular/tablet),
    // usa fallback com AudioBufferSourceNode, que funciona em qualquer origem.
    if (typeof AudioWorkletNode !== 'undefined' && context.audioWorklet) {
      createPcmPlayer(context)
        .then((player) => {
          this.sink = new WorkletPcmSink(player);
        })
        .catch(() => {
          this.sink = new BufferQueuePcmSink(context);
        });
    } else {
      this.sink = new BufferQueuePcmSink(context);
    }

    return context;
  }

  private resetPlayer(): void {
    this.sink?.reset();
  }
}

class WorkletPcmSink implements PcmAudioSink {
  constructor(private readonly player: AudioWorkletNode) {}

  push(pcm: ArrayBuffer): void {
    // Transfere o buffer para a thread de áudio, sem cópia.
    this.player.port.postMessage(pcm, [pcm]);
  }

  reset(): void {
    this.player.port.postMessage('reset');
  }
}

/**
 * Fallback para contextos não-seguros (ex.: acesso via http://<ip-local>:4200 em celular/tablet),
 * onde AudioWorkletNode não existe no navegador.
 */
class BufferQueuePcmSink implements PcmAudioSink {
  private readonly activeSources = new Set<AudioBufferSourceNode>();
  private nextPlayTime = 0;

  constructor(private readonly context: AudioContext) {}

  push(pcm: ArrayBuffer): void {
    const samples = new Int16Array(pcm);
    if (samples.length === 0) {
      return;
    }

    const buffer = this.context.createBuffer(1, samples.length, AUDIO_SAMPLE_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      channel[i] = samples[i] / 32768;
    }

    const now = this.context.currentTime;
    if (this.nextPlayTime < now) {
      this.nextPlayTime = now + AUDIO_PREBUFFER_SECONDS;
    } else if (this.nextPlayTime - now > AUDIO_CAPACITY_SECONDS) {
      this.reset();
      this.nextPlayTime = now + AUDIO_TARGET_BUFFER_SECONDS;
    }

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      source.disconnect();
    };
    source.start(this.nextPlayTime);
    this.nextPlayTime += buffer.duration;
  }

  reset(): void {
    for (const source of this.activeSources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Já encerrado.
      }
      source.disconnect();
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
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
