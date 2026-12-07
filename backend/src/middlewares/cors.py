import os
import re

from fastapi import FastAPI
from starlette.middleware.cors import CORSMiddleware

from middlewares.origin_guard import OriginGuardMiddleware

# Frontend na porta 4200 em localhost ou IP de rede privada.
DEFAULT_ORIGIN_REGEX = (
    r"https?://"
    r"(localhost|127\.0\.0\.1|\[::1\]"
    r"|10(\.\d{1,3}){3}"
    r"|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}"
    r"|192\.168(\.\d{1,3}){2})"
    r":4200"
)


def allowed_origins_from_env() -> list[str]:
    """Origens extras: CCTV_ALLOWED_ORIGINS=http://a:8080,https://b"""
    raw = os.getenv("CCTV_ALLOWED_ORIGINS", "")
    return [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]


def configure_cors(app: FastAPI, allow_origins: list[str] | None = None, allow_origin_regex: str = DEFAULT_ORIGIN_REGEX) -> None:
    origins = allowed_origins_from_env() if allow_origins is None else allow_origins
    pattern = re.compile(allow_origin_regex)

    def is_allowed(origin: str) -> bool:
        return origin in origins or pattern.fullmatch(origin) is not None

    # O último middleware adicionado roda primeiro: o guard filtra antes do CORS.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_origin_regex=allow_origin_regex,
        allow_credentials=False,  # Sem cookies
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type"],
    )
    app.add_middleware(OriginGuardMiddleware, is_allowed=is_allowed)
