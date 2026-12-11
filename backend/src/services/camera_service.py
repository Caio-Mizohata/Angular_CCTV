import os

# RTSP por TCP: UDP perde pacotes/não conecta através de NAT e da internet. Precisa ser definido antes de abrir a captura.
os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")
# Silencia o log nativo do OpenCV/FFmpeg: fura o formato dos logs e pode conter a URL com senha.
os.environ.setdefault("OPENCV_LOG_LEVEL", "ERROR")
os.environ.setdefault("OPENCV_FFMPEG_LOGLEVEL", "-8")  # AV_LOG_QUIET

import cv2
import logging
import threading
import asyncio
from typing import Callable
from fastapi import WebSocket

logger = logging.getLogger(__name__)

# Sem timeout, a abertura ou um cap.read() podem travar indefinidamente se o DVR parar de responder.
CAPTURE_TIMEOUT_MS = 5000

class CameraService:
    def __init__(self, camera_id: str, rtsp_url: str):
        self.camera_id = camera_id
        self.rtsp_url = rtsp_url

    async def broadcast(self, data: bytes, conexoes: set[WebSocket], on_disconnect: Callable):
        """Método interno para enviar os frames para os websockets."""
        # Itera sobre uma cópia da lista de conexões
        for connection in list(conexoes):
            try:
                await asyncio.wait_for(connection.send_bytes(data), timeout=5)
            except Exception:
                # Se a conexão cair no meio do envio, avisa o Protocolo para removê-la
                await self.close_connections({connection}, on_disconnect)

    async def close_connections(self, conexoes: set[WebSocket], on_disconnect: Callable):
        """Encerra os clientes quando a captura falha, permitindo reconexão."""
        connections = list(conexoes)
        for connection in connections:
            on_disconnect(connection, self.camera_id)
        for connection in connections:
            try:
                await asyncio.wait_for(connection.close(code=1011), timeout=5)
            except Exception:
                logger.debug("Conexão já encerrada para câmera %s", self.camera_id)

    def start_capture(self, conexoes: set[WebSocket], loop: asyncio.AbstractEventLoop, stop_event: threading.Event, on_disconnect: Callable, previous_capture: threading.Thread | None = None):
        """Captura frames sem acumular envios quando o cliente está lento."""
        cap = None
        pending_send = None
        try:
            # Garante uma única conexão RTSP por câmera: espera a captura anterior liberar a sessão no DVR.
            if previous_capture is not None:
                previous_capture.join()
            if stop_event.is_set():
                return

            cap = cv2.VideoCapture(
                self.rtsp_url,
                cv2.CAP_FFMPEG,
                [cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, CAPTURE_TIMEOUT_MS, cv2.CAP_PROP_READ_TIMEOUT_MSEC, CAPTURE_TIMEOUT_MS],
            )
            if not cap.isOpened():
                logger.error("Não foi possível abrir a câmera %s", self.camera_id)
                return

            logger.info("Captura iniciada para câmera %s", self.camera_id)
            while not stop_event.is_set() and not loop.is_closed():
                ret, frame = cap.read()
                if not ret:
                    logger.warning("Falha ao ler frame da câmera %s", self.camera_id)
                    break

                # Continua lendo o RTSP, mas descarta frames enquanto há envio pendente.
                if pending_send is not None and not pending_send.done():
                    continue

                frame = cv2.resize(frame, (1280, 720))
                encoded, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 92])
                if not encoded:
                    continue

                pending_send = asyncio.run_coroutine_threadsafe(
                    self.broadcast(buffer.tobytes(), conexoes, on_disconnect), loop
                )
        except cv2.error:
            # Exceções do OpenCV podem incluir a URL com credenciais.
            logger.error("Erro de captura na câmera %s", self.camera_id)
        finally:
            if pending_send is not None:
                pending_send.cancel()
            if cap is not None:
                cap.release()
            if not stop_event.is_set() and not loop.is_closed():
                asyncio.run_coroutine_threadsafe(
                    self.close_connections(conexoes, on_disconnect), loop
                )
            logger.info("Captura encerrada para câmera %s", self.camera_id)
