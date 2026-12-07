import logging
from collections.abc import Callable

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

logger = logging.getLogger(__name__)


class OriginGuardMiddleware:
    """Recusa HTTP e WebSocket de origens não permitidas (o CORS não cobre WebSocket).

    Requisições sem Origin (curl, scripts) passam.
    """

    def __init__(self, app: ASGIApp, is_allowed: Callable[[str], bool]):
        self.app = app
        self.is_allowed = is_allowed

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return

        origin = next((value.decode("latin-1") for key, value in scope["headers"] if key == b"origin"), None)
        if origin is None or self.is_allowed(origin):
            await self.app(scope, receive, send)
            return

        logger.warning("Requisição recusada da origem %s", origin)
        if scope["type"] == "websocket":
            # Fechar antes de aceitar responde 403
            await send({"type": "websocket.close", "code": 1008})
            return
        await JSONResponse({"detail": "Origem não permitida"}, status_code=403)(scope, receive, send)
