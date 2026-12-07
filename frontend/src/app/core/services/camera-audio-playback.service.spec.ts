import { afterEach, describe, expect, it, vi } from 'vitest';

import { CameraAudioPlaybackService } from './camera-audio-playback.service';

describe('CameraAudioPlaybackService fallback sem AudioWorkletNode', () => {
  const originalAudioContext = globalThis.AudioContext;
  const originalWorkletNode = globalThis.AudioWorkletNode;

  afterEach(() => {
    globalThis.AudioContext = originalAudioContext;
    globalThis.AudioWorkletNode = originalWorkletNode;
  });

  it('ativa e agenda áudio PCM usando AudioBufferSourceNode quando AudioWorkletNode não existe', () => {
    const start = vi.fn();
    const stop = vi.fn();
    const disconnect = vi.fn();
    const resume = vi.fn().mockResolvedValue(undefined);

    class FakeAudioContext {
      currentTime = 1;
      destination = {};
      resume = resume;

      createBuffer(_channels: number, length: number, sampleRate: number) {
        const data = new Float32Array(length);
        return {
          duration: length / sampleRate,
          getChannelData: () => data,
        };
      }

      createBufferSource() {
        return {
          buffer: null,
          onended: null as (() => void) | null,
          connect: vi.fn(),
          disconnect,
          start,
          stop,
        };
      }
    }

    globalThis.AudioContext = FakeAudioContext as unknown as typeof AudioContext;
    globalThis.AudioWorkletNode = undefined as unknown as typeof AudioWorkletNode;

    const service = new CameraAudioPlaybackService();
    expect(service.activate('cam-1')).toBe(true);
    expect(service.activeCameraId()).toBe('cam-1');
    expect(resume).toHaveBeenCalledTimes(1);

    const pcm = new Int16Array([0, 16384, -16384]).buffer;
    service.push('cam-1', pcm);
    expect(start).toHaveBeenCalledTimes(1);

    service.release('cam-1');
    expect(service.activeCameraId()).toBeNull();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
