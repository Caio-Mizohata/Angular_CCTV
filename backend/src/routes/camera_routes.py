from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from routes.camera_api import Repository
from w_sockets.RTSP import RTSP_Protocol
from w_sockets.audio import AudioProtocol
from w_sockets.camera_lookup import resolve_camera_url, stream_key

router: APIRouter = APIRouter()
rtsp_protocol = RTSP_Protocol()
audio_protocol = AudioProtocol()


async def _keep_open(websocket: WebSocket) -> None:
    """Ignora os pings até o cliente desconectar."""
    try:
        while True:
            await websocket.receive_text()
    except (WebSocketDisconnect, RuntimeError):
        pass


# Vídeo (frames JPEG)
@router.websocket("/ws/camera/{camera_id}")
async def camera_stream(websocket: WebSocket, camera_id: str, repository: Repository):
    await websocket.accept()
    rtsp_url = await resolve_camera_url(websocket, repository, camera_id)
    if rtsp_url is None:
        return
    
    # Sessão indexada pela URL: trocar a URL não reaproveita a captura antiga.
    key = stream_key(rtsp_url)
    rtsp_protocol.connect(websocket, key, rtsp_url)
    try:
        await _keep_open(websocket)
    finally:
        rtsp_protocol.disconnect(websocket, key)


# Áudio (PCM s16le, 16 kHz, mono)
@router.websocket("/ws/audio/{camera_id}")
async def camera_audio_stream(websocket: WebSocket, camera_id: str, repository: Repository):
    await websocket.accept()
    rtsp_url = await resolve_camera_url(websocket, repository, camera_id)
    if rtsp_url is None:
        return

    key = stream_key(rtsp_url)
    if not await audio_protocol.connect(websocket, key, rtsp_url):
        return
    try:
        await _keep_open(websocket)
    finally:
        await audio_protocol.disconnect(websocket, key)
