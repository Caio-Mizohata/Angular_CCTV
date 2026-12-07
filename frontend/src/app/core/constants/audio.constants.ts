// Deve coincidir com AUDIO_SAMPLE_RATE do backend (services/audio_service.py).
export const AUDIO_SAMPLE_RATE: number = 16000;

// Nível-alvo do buffer de reprodução: é o atraso mantido em regime permanente.
export const AUDIO_TARGET_BUFFER_SECONDS: number = 0.2;

// Quanto áudio acumular antes de começar a tocar (absorve o jitter da rede).
export const AUDIO_PREBUFFER_SECONDS: number = 0.2;

// Capacidade máxima do buffer circular no worklet.
export const AUDIO_CAPACITY_SECONDS: number = 3;
