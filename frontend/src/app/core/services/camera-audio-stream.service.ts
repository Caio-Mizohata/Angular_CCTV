import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { WEBSOCKET_AUDIO_PATH } from '../constants/websocket.constants';
import { buildBackendWebSocketUrl, openBinaryWebSocket } from './binary-websocket';

/** Recebe o áudio PCM (s16le, mono) de uma única câmera. */
@Injectable({ providedIn: 'root' })
export class CameraAudioStreamService {
  private readonly location = inject(DOCUMENT).location;

  connect(cameraId: string): Observable<ArrayBuffer> {
    return openBinaryWebSocket(buildBackendWebSocketUrl(this.location, WEBSOCKET_AUDIO_PATH, cameraId), 'arraybuffer');
  }
}
