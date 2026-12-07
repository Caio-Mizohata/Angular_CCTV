import sqlite3
import uuid
from dataclasses import dataclass
from pathlib import Path

from database.connection import DATABASE_PATH, connect

_COLUMNS = "id, label, url, stream_enabled, url_revision"


@dataclass(frozen=True)
class Camera:
    id: str
    label: str
    url: str  
    stream_enabled: bool
    url_revision: int  


def _to_camera(row: sqlite3.Row) -> Camera:
    return Camera(
        id=row["id"],
        label=row["label"],
        url=row["url"],
        stream_enabled=bool(row["stream_enabled"]),
        url_revision=row["url_revision"],
    )


class CameraRepository:
    """CRUD da tabela `cameras`."""

    def __init__(self, path: Path = DATABASE_PATH):
        self._path = path

    def list(self) -> list[Camera]:
        with connect(self._path) as db:
            rows = db.execute(f"SELECT {_COLUMNS} FROM cameras ORDER BY position, created_at").fetchall()
        return [_to_camera(row) for row in rows]

    def get(self, camera_id: str) -> Camera | None:
        with connect(self._path) as db:
            row = db.execute(f"SELECT {_COLUMNS} FROM cameras WHERE id = ?", (camera_id,)).fetchone()
        return _to_camera(row) if row else None

    def create(self, url: str, label: str = "", stream_enabled: bool = True) -> Camera:
        """Nome vazio vira "Câmera N"."""
        camera_id = str(uuid.uuid4())
        with connect(self._path) as db:
            total, next_position = db.execute(
                "SELECT COUNT(*), COALESCE(MAX(position), -1) + 1 FROM cameras"
            ).fetchone()
            db.execute(
                "INSERT INTO cameras (id, label, url, stream_enabled, position) VALUES (?, ?, ?, ?, ?)",
                (camera_id, label or f"Câmera {total + 1}", url, int(stream_enabled), next_position),
            )
            row = db.execute(f"SELECT {_COLUMNS} FROM cameras WHERE id = ?", (camera_id,)).fetchone()
        return _to_camera(row)

    def update(self, camera_id: str, *, label: str | None = None, url: str | None = None, stream_enabled: bool | None = None) -> Camera | None:
        """Altera só os campos informados. None se o id não existir."""
        with connect(self._path) as db:
            db.execute(
                """
                UPDATE cameras
                   SET label = COALESCE(:label, label),
                       url_revision = url_revision + (:url IS NOT NULL AND :url <> url),
                       url = COALESCE(:url, url),
                       stream_enabled = COALESCE(:stream_enabled, stream_enabled)
                 WHERE id = :id
                """,
                {
                    "id": camera_id,
                    "label": label,
                    "url": url,
                    "stream_enabled": None if stream_enabled is None else int(stream_enabled),
                },
            )
            row = db.execute(f"SELECT {_COLUMNS} FROM cameras WHERE id = ?", (camera_id,)).fetchone()
        return _to_camera(row) if row else None

    def delete(self, camera_id: str) -> bool:
        with connect(self._path) as db:
            return db.execute("DELETE FROM cameras WHERE id = ?", (camera_id,)).rowcount > 0
