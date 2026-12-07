import { WEBSOCKET_BACKEND_PORT } from '../constants/websocket.constants';

/** URL HTTP do backend no host da página. */
export function buildBackendHttpUrl(location: Location, path: string): string {
  return `${location.protocol}//${location.hostname}:${WEBSOCKET_BACKEND_PORT}${path}`;
}

/** URL WebSocket do backend no host da página. */
export function buildBackendWebSocketUrl(location: Location, path: string, cameraId: string): string {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.hostname}:${WEBSOCKET_BACKEND_PORT}${path}/${encodeURIComponent(cameraId)}`;
}
