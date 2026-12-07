import asyncio
import logging
from dataclasses import dataclass
from typing import Callable

from fastapi import WebSocket, status

logger = logging.getLogger(__name__)

AUDIO_SAMPLE_RATE = 16000  # Hz, mono, PCM s16le. Deve coincidir com AUDIO_SAMPLE_RATE do frontend.
AUDIO_CHUNK_BYTES = 1024  # 512 amostras = 32 ms de áudio por mensagem WebSocket (tamanho par: nunca corta uma amostra)
CLIENT_QUEUE_SIZE = 50  # Limite por cliente; acima disso descarta o áudio mais antigo
SEND_TIMEOUT_SECONDS = 5
PROCESS_STOP_TIMEOUT_SECONDS = 2


def build_ffmpeg_audio_command(rtsp_url: str) -> list[str]:
    """Comando do ffmpeg que lê somente o áudio do RTSP e grava PCM no stdout."""
    return [
        "ffmpeg",
        "-hide_banner",
        "-loglevel", "error",
        "-nostdin",
        "-rtsp_transport", "tcp",
        "-timeout", "5000000",  # Encerra se o DVR parar de responder (5 s)
        "-fflags", "nobuffer",
        "-flags", "low_delay",
        "-i", rtsp_url,
        "-vn", "-sn", "-dn",  # Ignora vídeo, legendas e dados
        "-ac", "1",
        "-ar", str(AUDIO_SAMPLE_RATE),
        "-f", "s16le",
        "-acodec", "pcm_s16le",
        "-flush_packets", "1",
        "pipe:1",
    ]


@dataclass
class _AudioClient:
    queue: asyncio.Queue[bytes]
    sender: asyncio.Task


class CameraAudioSession:
    """Captura o áudio de UMA câmera (um processo ffmpeg) e o envia somente aos seus clientes.

    Encerra quando `stop()` é chamado (último cliente saiu) ou quando o ffmpeg termina sozinho
    (câmera sem áudio, sem sinal...). No segundo caso avisa `on_finished` e fecha os clientes com 1011,
    para o frontend saber que não há áudio.
    """

    def __init__(self, camera_id: str, rtsp_url: str, on_finished: Callable[["CameraAudioSession"], None]):
        self.camera_id = camera_id
        self._rtsp_url = rtsp_url
        self._on_finished = on_finished
        self._clients: dict[WebSocket, _AudioClient] = {}
        self._process: asyncio.subprocess.Process | None = None
        self._reader: asyncio.Task | None = None
        self._stopped = False

    @property
    def has_clients(self) -> bool:
        return bool(self._clients)

    async def start(self) -> None:
        """Inicia o ffmpeg. Levanta OSError se o executável não for encontrado."""
        # stderr descartado: as mensagens do ffmpeg podem conter a URL RTSP com credenciais.
        self._process = await asyncio.create_subprocess_exec(
            *build_ffmpeg_audio_command(self._rtsp_url),
            stdin=asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        self._reader = asyncio.create_task(self._read_until_end())
        logger.info("Captura de áudio iniciada para câmera %s", self.camera_id)

    def add_client(self, websocket: WebSocket) -> None:
        queue: asyncio.Queue[bytes] = asyncio.Queue(maxsize=CLIENT_QUEUE_SIZE)
        sender = asyncio.create_task(self._send_loop(websocket, queue))
        self._clients[websocket] = _AudioClient(queue, sender)

    def remove_client(self, websocket: WebSocket) -> None:
        client = self._clients.pop(websocket, None)
        if client is not None:
            client.sender.cancel()

    async def stop(self) -> None:
        if self._reader is not None:
            self._reader.cancel()
        await self._shutdown()

    async def _read_until_end(self) -> None:
        assert self._process is not None and self._process.stdout is not None
        stdout = self._process.stdout
        try:
            while True:
                # Pacotes de tamanho fixo e par: o frontend nunca recebe meia amostra.
                self._publish(await stdout.readexactly(AUDIO_CHUNK_BYTES))
        except asyncio.IncompleteReadError:
            pass  # ffmpeg encerrou (o resto parcial é descartado)
        except Exception:
            logger.error("Erro na captura de áudio da câmera %s", self.camera_id)

        # Só chega aqui se o ffmpeg terminou sozinho: stop() cancela esta task antes.
        if not self._stopped:
            logger.warning("Áudio da câmera %s encerrado pelo ffmpeg", self.camera_id)
            self._on_finished(self)
            await self._shutdown()

    def _publish(self, data: bytes) -> None:
        for client in self._clients.values():
            if client.queue.full():
                client.queue.get_nowait()  # Prioriza o áudio mais recente em clientes lentos
            client.queue.put_nowait(data)

    async def _send_loop(self, websocket: WebSocket, queue: asyncio.Queue[bytes]) -> None:
        try:
            while True:
                data = await queue.get()
                await asyncio.wait_for(websocket.send_bytes(data), timeout=SEND_TIMEOUT_SECONDS)
        except asyncio.CancelledError:
            raise
        except Exception:
            # Cliente caiu: para de enfileirar áudio para ele. O endpoint finaliza ao receber o disconnect.
            self._clients.pop(websocket, None)

    async def _shutdown(self) -> None:
        """Fecha os clientes e encerra o ffmpeg. Idempotente."""
        if self._stopped:
            return
        self._stopped = True

        clients, self._clients = self._clients, {}
        for client in clients.values():
            client.sender.cancel()
        for websocket in clients:
            try:
                await asyncio.wait_for(
                    websocket.close(code=status.WS_1011_INTERNAL_ERROR), timeout=SEND_TIMEOUT_SECONDS
                )
            except Exception:
                logger.debug("Conexão de áudio já encerrada para câmera %s", self.camera_id)

        await self._terminate_process()
        logger.info("Captura de áudio encerrada para câmera %s", self.camera_id)

    async def _terminate_process(self) -> None:
        process = self._process
        if process is None or process.returncode is not None:
            return
        try:
            process.terminate()
            await asyncio.wait_for(process.wait(), timeout=PROCESS_STOP_TIMEOUT_SECONDS)
        except TimeoutError:
            process.kill()
            await process.wait()
        except ProcessLookupError:
            pass
