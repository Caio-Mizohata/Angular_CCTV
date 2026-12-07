import logging

from fastapi import WebSocket, status

from services.audio_service import CameraAudioSession

logger = logging.getLogger(__name__)


async def _reject(websocket: WebSocket, code: int) -> bool:
    await websocket.close(code=code)
    return False


class AudioProtocol:
    """Uma sessão de áudio (um ffmpeg) por câmera, compartilhada apenas entre os clientes dessa câmera."""

    def __init__(self):
        self._sessions: dict[str, CameraAudioSession] = {}

    async def connect(self, websocket: WebSocket, camera_id: str, rtsp_url: str) -> bool:
        """Inscreve o cliente. False se a conexão foi recusada."""
        session = self._sessions.get(camera_id) or await self._start_session(camera_id, rtsp_url)
        if session is None:
            return await _reject(websocket, status.WS_1011_INTERNAL_ERROR)

        session.add_client(websocket)
        return True

    async def disconnect(self, websocket: WebSocket, camera_id: str) -> None:
        session = self._sessions.get(camera_id)
        if session is None:
            return

        session.remove_client(websocket)
        if not session.has_clients:
            self._forget(session)
            await session.stop()

    async def _start_session(self, camera_id: str, rtsp_url: str) -> CameraAudioSession | None:
        session = CameraAudioSession(camera_id, rtsp_url, on_finished=self._forget)
        # Registra antes do await: um segundo cliente da mesma câmera reusa esta sessão.
        self._sessions[camera_id] = session
        try:
            await session.start()
        except OSError:
            logger.error("Não foi possível executar o ffmpeg (verifique se está instalado no PATH)")
            self._forget(session)
            await session.stop()
            return None
        return session

    def _forget(self, session: CameraAudioSession) -> None:
        if self._sessions.get(session.camera_id) is session:
            del self._sessions[session.camera_id]
