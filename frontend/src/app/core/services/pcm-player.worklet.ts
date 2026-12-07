export const PCM_PLAYER_PROCESSOR_NAME = 'pcm-player';

/**
 * AudioWorklet que toca PCM s16le mono em um buffer circular contínuo.
 *
 * - Reamostragem linear com fase mantida entre pacotes: sem cliques nas fronteiras.
 * - Controle de nível: a taxa de leitura varia até ±2% conforme o buffer se afasta do alvo,
 *   corrigindo lag acumulado (drift entre o relógio do DVR e o do navegador) sem pular áudio.
 * - Pré-buffer antes de tocar e reinício do pré-buffer após subcarga.
 *
 * Mensagens recebidas: ArrayBuffer com PCM Int16 (transferido), ou 'reset'.
 * Fonte de código em string porque o worklet é carregado via Blob URL.
 */
export const PCM_PLAYER_WORKLET_SOURCE: string = `
class PcmPlayerProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.inputRate = opts.inputRate;
    this.targetSamples = Math.round(opts.targetSeconds * this.inputRate);
    this.prebufferSamples = Math.round(opts.prebufferSeconds * this.inputRate);
    this.capacity = Math.round(opts.capacitySeconds * this.inputRate);
    this.ring = new Float32Array(this.capacity);
    this.reset();
    this.port.onmessage = (event) => {
      if (event.data === 'reset') {
        this.reset();
        return;
      }
      this.enqueue(event.data);
    };
  }

  reset() {
    this.writeIndex = 0;
    this.readPos = 0;
    this.buffering = true;
  }

  enqueue(buffer) {
    const samples = new Int16Array(buffer);
    for (let i = 0; i < samples.length; i++) {
      this.ring[this.writeIndex % this.capacity] = samples[i] / 32768;
      this.writeIndex++;
    }
    if (this.writeIndex - this.readPos > this.capacity - 2) {
      // Atraso acima da capacidade: descarta o excedente e volta ao alvo.
      this.readPos = this.writeIndex - this.targetSamples;
    }
  }

  process(inputs, outputs) {
    const out = outputs[0] && outputs[0][0];
    if (!out) {
      return true;
    }

    const available = this.writeIndex - this.readPos;
    if (this.buffering) {
      if (available < this.prebufferSamples) {
        out.fill(0);
        return true;
      }
      this.buffering = false;
    }

    const error = (available - this.targetSamples) / this.targetSamples;
    const rateAdjust = Math.min(1.02, Math.max(0.98, 1 + 0.02 * error));
    const step = (this.inputRate / sampleRate) * rateAdjust;

    for (let i = 0; i < out.length; i++) {
      const index = Math.floor(this.readPos);
      if (this.writeIndex - index < 2) {
        out.fill(0, i);
        this.buffering = true;
        return true;
      }
      const fraction = this.readPos - index;
      const a = this.ring[index % this.capacity];
      const b = this.ring[(index + 1) % this.capacity];
      out[i] = a + (b - a) * fraction;
      this.readPos += step;
    }
    return true;
  }
}

registerProcessor('${PCM_PLAYER_PROCESSOR_NAME}', PcmPlayerProcessor);
`;
