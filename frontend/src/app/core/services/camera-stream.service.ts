import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { MonoTypeOperatorFunction, Observable, retry, throwError, timer } from 'rxjs';

import { WEBSOCKET_CAMERA_PATH, WEBSOCKET_MAX_RECONNECT_ATTEMPTS, WEBSOCKET_MAX_RECONNECT_DELAY_MS, WEBSOCKET_RECONNECT_DELAY_MS } from '../constants/websocket.constants';
import { buildBackendWebSocketUrl, CameraStreamError, openBinaryWebSocket, WEBSOCKET_POLICY_VIOLATION_CODE } from './binary-websocket';

export { CameraStreamError } from './binary-websocket';

/** Recebe os quadros JPEG de uma câmera. */
@Injectable({ providedIn: 'root' })
export class CameraStreamService {
  private readonly location = inject(DOCUMENT).location;

  connect(cameraId: string): Observable<Blob> {
    return openBinaryWebSocket(buildBackendWebSocketUrl(this.location, WEBSOCKET_CAMERA_PATH, cameraId), 'blob');
  }
}

/**
 * Reconecta com backoff exponencial (2s, 4s, 8s... até o máximo) por um número limitado de tentativas.
 * Não tenta de novo se o backend recusou a câmera (código 1008).
 * `onRetry` recebe o número da tentativa (1, 2, ...) antes de cada espera.
 */
export function reconnectWithBackoff<T>(onRetry: (attempt: number) => void): MonoTypeOperatorFunction<T> {
  return retry({
    count: WEBSOCKET_MAX_RECONNECT_ATTEMPTS,
    delay: (error: unknown, attempt) => {
      if (error instanceof CameraStreamError && error.code === WEBSOCKET_POLICY_VIOLATION_CODE) {
        return throwError(() => error);
      }

      onRetry(attempt);
      return timer(Math.min(WEBSOCKET_RECONNECT_DELAY_MS * 2 ** (attempt - 1), WEBSOCKET_MAX_RECONNECT_DELAY_MS));
    },
  });
}
