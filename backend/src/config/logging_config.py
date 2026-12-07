import logging
import logging.config
import os
import sys

# Cores ANSI, desligadas fora de terminal ou com NO_COLOR definido.
_USE_COLOR = sys.stderr.isatty() and "NO_COLOR" not in os.environ

_RESET = "\033[0m"
_DIM = "\033[2m"
_BOLD = "\033[1m"
_RED = "\033[31m"
_GREEN = "\033[32m"
_YELLOW = "\033[33m"
_CYAN = "\033[36m"
_MAGENTA = "\033[35m"

_LEVEL_COLORS = {
    "DEBUG": _DIM,
    "INFO": _GREEN,
    "WARNING": _YELLOW,
    "ERROR": _RED,
    "CRITICAL": _BOLD + _RED,
}

DATE_FORMAT = "%d/%b/%Y %H:%M:%S"


def _paint(text: str, color: str) -> str:
    return f"{color}{text}{_RESET}" if _USE_COLOR else text


def _status_color(status: int) -> str:
    if status >= 500:
        return _BOLD + _RED
    if status >= 400:
        return _YELLOW
    if status >= 300:
        return _CYAN
    return _GREEN


def _source(name: str) -> str:
    """`services.camera_service` → `camera_service`; loggers do uvicorn → `uvicorn`."""
    return "uvicorn" if name.startswith("uvicorn") else name.rsplit(".", 1)[-1]


def _ws_status_color(status: str) -> str:
    return _GREEN if status == "[accepted]" else _YELLOW


class ConsoleFormatter(logging.Formatter):
    """`[06/Dec/2026 22:08:15] INFO     camera_service  Mensagem`"""

    def __init__(self) -> None:
        super().__init__(datefmt=DATE_FORMAT)

    def format(self, record: logging.LogRecord) -> str:
        timestamp = _paint(f"[{self.formatTime(record, self.datefmt)}]", _DIM)

        # Handshake WebSocket do uvicorn: mesmo formato das requisições HTTP.
        if isinstance(record.msg, str) and record.msg.startswith('%s - "WebSocket %s"') and record.args:
            client, path, *rest = record.args  # type: ignore[misc]
            status = str(rest[0]) if rest else record.msg.rsplit(" ", 1)[-1]
            return f'{timestamp} "WS {path}" {_paint(status, _ws_status_color(status))}  {_paint(str(client), _DIM)}'

        level = _paint(f"{record.levelname:<8}", _LEVEL_COLORS.get(record.levelname, ""))
        source = _paint(f"{_source(record.name):<15}", _MAGENTA)
        line = f"{timestamp} {level} {source} {record.getMessage()}"

        if record.exc_info:
            line += "\n" + self.formatException(record.exc_info)
        return line


class AccessFormatter(logging.Formatter):
    """Saída do log: `[06/Dec/2026 22:08:15] "GET /api/cameras HTTP/1.1" 200  127.0.0.1:52344`"""

    def __init__(self) -> None:
        super().__init__(datefmt=DATE_FORMAT)

    def format(self, record: logging.LogRecord) -> str:
        timestamp = _paint(f"[{self.formatTime(record, self.datefmt)}]", _DIM)
        try:
            client, method, path, http_version, status = record.args  # type: ignore[misc]
        except (TypeError, ValueError):
            return f"{timestamp} {record.getMessage()}"

        request = f'"{method} {path} HTTP/{http_version}"'
        return f"{timestamp} {request} {_paint(str(status), _status_color(int(status)))}  {_paint(str(client), _DIM)}"


class DropNoiseFilter(logging.Filter):
    """Oculta "connection open/closed/rejected" do uvicorn, exceto em DEBUG."""

    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage()
        if message in ("connection open", "connection closed") or message.startswith("connection rejected"):
            return logging.getLogger("uvicorn").isEnabledFor(logging.DEBUG)
        return True


def build_logging_config(level: str | None = None) -> dict:
    level = (level or os.getenv("CCTV_LOG_LEVEL") or "INFO").upper()
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {
            "console": {"()": ConsoleFormatter},
            "access": {"()": AccessFormatter},
        },
        "filters": {"drop_noise": {"()": DropNoiseFilter}},
        "handlers": {
            "console": {
                "class": "logging.StreamHandler",
                "formatter": "console",
                "filters": ["drop_noise"],
                "stream": "ext://sys.stderr",
            },
            "access": {"class": "logging.StreamHandler", "formatter": "access", "stream": "ext://sys.stdout"},
        },
        "root": {"handlers": ["console"], "level": level},
        "loggers": {
            "uvicorn": {"handlers": ["console"], "level": level, "propagate": False},
            "uvicorn.error": {"level": level},
            "uvicorn.access": {"handlers": ["access"], "level": level, "propagate": False},
        },
    }


def configure_logging(level: str | None = None) -> None:
    """Nível padrão INFO; mude com CCTV_LOG_LEVEL=DEBUG."""
    logging.config.dictConfig(build_logging_config(level))
