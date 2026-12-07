from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from w_sockets.RTSP import RTSP_Protocol
from w_sockets.audio import AudioProtocol

router: APIRouter = APIRouter()
rtsp_protocol = RTSP_Protocol()
audio_protocol = AudioProtocol()

# WebSocket endpoint para streaming de vídeo
@router.websocket("/ws/camera/{camera_id}")
async def camera_stream(websocket: WebSocket, camera_id: str):
    connected = await rtsp_protocol.connect(websocket, camera_id)
    if not connected:
        return

    try:
        while True:
            await websocket.receive_text()  # Mantém a conexão aberta
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        rtsp_protocol.disconnect(websocket, camera_id)


# WebSocket endpoint para áudio (PCM s16le, 16 kHz, mono) da mesma câmera
@router.websocket("/ws/audio/{camera_id}")
async def camera_audio_stream(websocket: WebSocket, camera_id: str):
    connected = await audio_protocol.connect(websocket, camera_id)
    if not connected:
        return

    try:
        while True:
            await websocket.receive_text()  # Mantém a conexão aberta
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        await audio_protocol.disconnect(websocket, camera_id)
