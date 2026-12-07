import { Observable } from 'rxjs';

import { WEBSOCKET_BACKEND_PORT, WEBSOCKET_KEEPALIVE_INTERVAL_MS } from '../constants/websocket.constants';

/** Código de fechamento usado pelo backend quando a câmera não existe ou não é permitida: não adianta reconectar. */
export const WEBSOCKET_POLICY_VIOLATION_CODE = 1008;

export class CameraStreamError extends Error {
  constructor(
    message: string,
    readonly code: number,
    readonly wasOpened: boolean,
    readonly receivedFrame: boolean,
  ) {
    super(message);
    this.name = 'CameraStreamError';
  }
}

type BinaryPayload<T extends BinaryType> = T extends 'blob' ? Blob : ArrayBuffer;

/** Monta a URL do backend usando o mesmo host da página (ws:// ou wss:// conforme o protocolo). */
export function buildBackendWebSocketUrl(location: Location, path: string, cameraId: string): string {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.hostname}:${WEBSOCKET_BACKEND_PORT}${path}/${encodeURIComponent(cameraId)}`;
}

/**
 * Abre um WebSocket que recebe mensagens binárias e as emite como Observable.
 *
 * - Envia "ping" periódico para manter a conexão viva.
 * - Completa se o servidor fechar de forma limpa após já ter enviado dados; caso contrário, emite CameraStreamError.
 * - Ao cancelar a inscrição, fecha o socket e limpa o keepalive.
 */
export function openBinaryWebSocket<T extends BinaryType>(url: string, binaryType: T): Observable<BinaryPayload<T>> {
  return new Observable<BinaryPayload<T>>((subscriber) => {
    const socket = new WebSocket(url);
    socket.binaryType = binaryType;
    let keepAlive: ReturnType<typeof setInterval> | undefined;
    let wasOpened = false;
    let receivedFrame = false;

    const fail = (message: string, code: number) =>
      subscriber.error(new CameraStreamError(`${message} (${url})`, code, wasOpened, receivedFrame));

    socket.onopen = () => {
      wasOpened = true;
      keepAlive = setInterval(() => socket.send('ping'), WEBSOCKET_KEEPALIVE_INTERVAL_MS);
    };

    socket.onmessage = ({ data }: MessageEvent<unknown>) => {
      // Mensagens de texto (ex.: "pong") são ignoradas.
      if (typeof data !== 'string') {
        receivedFrame = true;
        subscriber.next(data as BinaryPayload<T>);
      }
    };

    // Após error/complete o Subscriber já ignora novas notificações, então não é preciso checar `closed`.
    socket.onerror = () => fail('WebSocket error', 1006);

    socket.onclose = (event) => {
      if (receivedFrame && event.wasClean) {
        subscriber.complete();
      } else {
        fail('WebSocket closed', event.code);
      }
    };

    return () => {
      clearInterval(keepAlive);
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      if (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  });
}
