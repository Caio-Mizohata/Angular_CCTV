import hashlib
import logging

from fastapi import WebSocket, status
from starlette.concurrency import run_in_threadpool

from database import CameraRepository

logger = logging.getLogger(__name__)


def stream_key(rtsp_url: str) -> str:
    """Chave da sessão por URL; usada nos logs no lugar da URL."""
    return hashlib.sha256(rtsp_url.encode()).hexdigest()[:12]


async def resolve_camera_url(websocket: WebSocket, repository: CameraRepository, camera_id: str) -> str | None:
    """URL RTSP da câmera no banco. Inexistente ou desativada: fecha com 1008."""
    camera = await run_in_threadpool(repository.get, camera_id)
    if camera is None or not camera.stream_enabled:
        logger.warning("Câmera inexistente ou desativada: %s", camera_id)
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return None
    return camera.url
