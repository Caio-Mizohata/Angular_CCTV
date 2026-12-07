from urllib.parse import urlsplit, urlunsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator

from database import Camera

# Espelhadas em frontend/src/app/core/constants/camera.constants.ts.
CAMERA_LABEL_MAX_LENGTH = 40
CAMERA_URL_MAX_LENGTH = 2048
ALLOWED_SCHEMES = {"rtsp", "rtsps"}
PASSWORD_MASK = "****"


def validate_rtsp_url(value: str) -> str:
    url = value.strip()
    if not url or len(url) > CAMERA_URL_MAX_LENGTH or any(char.isspace() for char in url):
        raise ValueError("URL deve começar com rtsp:// ou rtsps://")
    try:
        parts = urlsplit(url)
        hostname = parts.hostname
        parts.port  # ValueError se a porta for inválida
    except ValueError:
        raise ValueError("URL RTSP mal formada") from None
    if parts.scheme.lower() not in ALLOWED_SCHEMES or not hostname:
        raise ValueError("URL deve começar com rtsp:// ou rtsps://")
    return url


def mask_rtsp_url(url: str) -> str:
    """Troca a senha da URL por ****."""
    parts = urlsplit(url)
    if parts.password is None:
        return url
    host = parts.netloc.rsplit("@", 1)[1]
    return urlunsplit(parts._replace(netloc=f"{parts.username}:{PASSWORD_MASK}@{host}"))


def _normalize_label(value: str) -> str:
    return value.strip()[:CAMERA_LABEL_MAX_LENGTH]


class CameraCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: str
    label: str = ""
    streamEnabled: bool = True

    @field_validator("url")
    @classmethod
    def _check_url(cls, value: str) -> str:
        return validate_rtsp_url(value)

    @field_validator("label")
    @classmethod
    def _check_label(cls, value: str) -> str:
        return _normalize_label(value)


class CameraUpdate(BaseModel):
    """Campos ausentes não mudam."""

    model_config = ConfigDict(extra="forbid")

    url: str | None = None
    label: str | None = None
    streamEnabled: bool | None = None

    @field_validator("url")
    @classmethod
    def _check_url(cls, value: str | None) -> str | None:
        return None if value is None else validate_rtsp_url(value)

    @field_validator("label")
    @classmethod
    def _check_label(cls, value: str | None) -> str | None:
        if value is None:
            return None
        label = _normalize_label(value)
        if not label:
            raise ValueError("Nome não pode ser vazio")
        return label


class CameraOut(BaseModel):
    """Resposta da API, com a senha mascarada."""

    id: str
    label: str
    url: str = Field(description="URL RTSP com senha mascarada")
    streamEnabled: bool
    urlRevision: int

    @classmethod
    def from_camera(cls, camera: Camera) -> "CameraOut":
        return cls(
            id=camera.id,
            label=camera.label,
            url=mask_rtsp_url(camera.url),
            streamEnabled=camera.stream_enabled,
            urlRevision=camera.url_revision,
        )
