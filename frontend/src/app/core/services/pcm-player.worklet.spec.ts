import { describe, expect, it } from 'vitest';

import { AUDIO_CAPACITY_SECONDS, AUDIO_PREBUFFER_SECONDS, AUDIO_TARGET_BUFFER_SECONDS } from '../constants/audio.constants';
import { PCM_PLAYER_PROCESSOR_NAME, PCM_PLAYER_WORKLET_SOURCE } from './pcm-player.worklet';

const CONTEXT_RATE = 48000;
const INPUT_RATE = 16000;
const BLOCK_FRAMES = 128;
const CHUNK_SAMPLES = 512; // 32 ms por pacote, como no backend
const TONE_HZ = 440;
const AMPLITUDE = 16000;

interface PlayerInstance {
  port: { onmessage: ((event: { data: unknown }) => void) | null };
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
  readonly writeIndex: number;
  readonly readPos: number;
}

type PlayerConstructor = new (options: unknown) => PlayerInstance;

function loadPlayerConstructor(): PlayerConstructor {
  const registry = new Map<string, PlayerConstructor>();
  class FakeAudioWorkletProcessor {
    port = { onmessage: null as ((event: { data: unknown }) => void) | null };
  }
  const register = (name: string, ctor: PlayerConstructor) => registry.set(name, ctor);
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', PCM_PLAYER_WORKLET_SOURCE)(
    FakeAudioWorkletProcessor,
    register,
    CONTEXT_RATE,
  );
  const ctor = registry.get(PCM_PLAYER_PROCESSOR_NAME);
  if (!ctor) {
    throw new Error('Processor não registrado');
  }
  return ctor;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SimulationResult {
  output: Float32Array;
  player: PlayerInstance;
}

/** Simula rede com jitter e um emissor com taxa `sourceRate`, rodando o processor em blocos de 128 frames. */
function simulate(seconds: number, sourceRate: number, maxJitterSeconds: number): SimulationResult {
  const Player = loadPlayerConstructor();
  const player = new Player({
    processorOptions: {
      inputRate: INPUT_RATE,
      targetSeconds: AUDIO_TARGET_BUFFER_SECONDS,
      prebufferSeconds: AUDIO_PREBUFFER_SECONDS,
      capacitySeconds: AUDIO_CAPACITY_SECONDS,
    },
  });

  // WebSocket sobre TCP entrega em ordem: o jitter atrasa pacotes, mas nunca os reordena.
  const random = mulberry32(42);
  const packets: { arrival: number; data: ArrayBuffer }[] = [];
  const chunkCount = Math.ceil((seconds * sourceRate) / CHUNK_SAMPLES);
  let lastArrival = 0;
  for (let chunk = 0; chunk < chunkCount; chunk++) {
    const samples = new Int16Array(CHUNK_SAMPLES);
    for (let i = 0; i < CHUNK_SAMPLES; i++) {
      const n = chunk * CHUNK_SAMPLES + i;
      samples[i] = Math.round(AMPLITUDE * Math.sin((2 * Math.PI * TONE_HZ * n) / sourceRate));
    }
    const produced = ((chunk + 1) * CHUNK_SAMPLES) / sourceRate;
    lastArrival = Math.max(lastArrival, produced + random() * maxJitterSeconds);
    packets.push({ arrival: lastArrival, data: samples.buffer });
  }

  const totalFrames = Math.round(seconds * CONTEXT_RATE);
  const output = new Float32Array(totalFrames);
  const block = new Float32Array(BLOCK_FRAMES);
  let nextPacket = 0;

  for (let frame = 0; frame < totalFrames; frame += BLOCK_FRAMES) {
    const now = frame / CONTEXT_RATE;
    while (nextPacket < packets.length && packets[nextPacket].arrival <= now) {
      player.port.onmessage?.({ data: packets[nextPacket].data });
      nextPacket++;
    }
    player.process([], [[block]]);
    output.set(block, frame);
  }

  return { output, player };
}

function maxSampleDelta(samples: Float32Array): number {
  let max = 0;
  for (let i = 1; i < samples.length; i++) {
    max = Math.max(max, Math.abs(samples[i] - samples[i - 1]));
  }
  return max;
}

function measuredFrequency(samples: Float32Array): number {
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i - 1] < 0 && samples[i] >= 0) {
      crossings++;
    }
  }
  return crossings / (samples.length / CONTEXT_RATE);
}

describe('PCM player worklet', () => {
  const steadyFrom = CONTEXT_RATE; // ignora o primeiro segundo (pré-buffer)
  const amplitude = AMPLITUDE / 32768;
  const maxSlope = (amplitude * 2 * Math.PI * TONE_HZ) / CONTEXT_RATE;

  it('toca sem descontinuidades com jitter de rede de até 80 ms', () => {
    const { output } = simulate(6, INPUT_RATE, 0.08);
    const steady = output.subarray(steadyFrom);

    // Qualquer clique (fronteira de pacote mal emendada ou subcarga) aparece como salto acima da inclinação natural.
    expect(maxSampleDelta(steady)).toBeLessThan(maxSlope * 1.5);
    expect(measuredFrequency(steady)).toBeCloseTo(TONE_HZ, -1);
  });

  it('acompanha drift de relógio sem acumular lag e sem perder a frequência', () => {
    const drift = 1.003; // o DVR envia 0,3% mais rápido que o navegador consome
    const { output, player } = simulate(20, INPUT_RATE * drift, 0.05);
    const steady = output.subarray(steadyFrom * 2);

    expect(maxSampleDelta(steady)).toBeLessThan(maxSlope * 1.5);
    expect(measuredFrequency(steady) / (TONE_HZ * drift)).toBeCloseTo(1, 2);

    // Nível do buffer (atraso) permanece perto do alvo, sem crescer.
    const bufferedSeconds = (player.writeIndex - player.readPos) / INPUT_RATE;
    expect(bufferedSeconds).toBeGreaterThan(0.02);
    expect(bufferedSeconds).toBeLessThan(0.6);
  });
});
