import asyncio
import logging
import threading
from fastapi import WebSocket

from config.conection import get_urls_config
from services.camera_service import CameraService

logger = logging.getLogger(__name__)

class RTSP_Protocol:
    def __init__(self):
        self.conexoes_ativas: dict[str, set[WebSocket]] = {}
        self.stream_threads: dict[str, threading.Thread] = {}
        self.stop_events: dict[str, threading.Event] = {}

    async def connect(self, websocket: WebSocket, camera_id: str) -> bool:
        await websocket.accept()
        try:
            rtsp_url = get_urls_config().get(camera_id)
        except ValueError:
            logger.error("Configuração de câmera incompleta")
            await websocket.close(code=1011)
            return False

        if not rtsp_url:
            logger.warning("Canal não configurado: %s", camera_id)
            await websocket.close(code=1008)
            return False

        # Garante que existe um conjunto de conexões para esta câmera
        if camera_id not in self.conexoes_ativas:
            self.conexoes_ativas[camera_id] = set()
        
        self.conexoes_ativas[camera_id].add(websocket)
        
        # Se for o primeiro cliente desta câmera, inicia a thread
        if len(self.conexoes_ativas[camera_id]) == 1:
            self.stop_events[camera_id] = threading.Event()
            
            camera_service = CameraService(camera_id, rtsp_url)
            
            # Inicia o serviço passando as referências de rede para ele
            thread = threading.Thread(
                target=camera_service.start_capture, 
                args=(
                    self.conexoes_ativas[camera_id], 
                    asyncio.get_running_loop(),
                    self.stop_events[camera_id],
                    self.disconnect,  # Passa a função para o serviço poder desconectar clientes que caírem
                    self.stream_threads.get(camera_id),  # Captura anterior, que pode ainda estar encerrando
                ), 
                daemon=True
            )
            self.stream_threads[camera_id] = thread
            try:
                thread.start()
            except Exception:
                self.disconnect(websocket, camera_id)
                raise

        return True

    def disconnect(self, websocket: WebSocket, camera_id: str):
        if websocket in self.conexoes_ativas.get(camera_id, ()):
            self.conexoes_ativas[camera_id].discard(websocket)
            
            # Se não houver mais clientes, encerra a thread
            if not self.conexoes_ativas[camera_id]:
                if camera_id in self.stop_events:
                    self.stop_events[camera_id].set()
                
                # Limpa os recursos desta câmera. A thread fica registrada: a próxima captura desta câmera espera ela terminar antes de abrir o RTSP.
                self.conexoes_ativas.pop(camera_id, None)
                self.stop_events.pop(camera_id, None)
