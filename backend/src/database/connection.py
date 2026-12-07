import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

# Padrão: backend/data/cctv.db. Pode ser trocado por CCTV_DB_PATH.
DATABASE_PATH = Path(os.getenv("CCTV_DB_PATH") or Path(__file__).resolve().parents[2] / "data" / "cctv.db")

# Aplicadas em ordem, uma vez cada (via PRAGMA user_version). Só acrescente no fim.
MIGRATIONS: tuple[str, ...] = (
    """
    CREATE TABLE cameras (
        id             TEXT    PRIMARY KEY,
        label          TEXT    NOT NULL,
        url            TEXT    NOT NULL,
        stream_enabled INTEGER NOT NULL DEFAULT 1 CHECK (stream_enabled IN (0, 1)),
        url_revision   INTEGER NOT NULL DEFAULT 0,
        position       INTEGER NOT NULL,
        created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    ) STRICT
    """,
)


@contextmanager
def connect(path: Path = DATABASE_PATH) -> Iterator[sqlite3.Connection]:
    """Uma conexão por operação (rotas rodam em threads). Commit no fim, rollback em erro."""
    connection = sqlite3.connect(path, timeout=5)
    connection.row_factory = sqlite3.Row
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def init_database(path: Path = DATABASE_PATH) -> None:
    """Cria o arquivo com permissão 600 e aplica as migrações pendentes."""
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    path.touch(mode=0o600, exist_ok=True)
    os.chmod(path, 0o600)

    connection = sqlite3.connect(path, timeout=5)
    try:
        connection.execute("PRAGMA journal_mode = WAL")
        version = connection.execute("PRAGMA user_version").fetchone()[0]
        for index in range(version, len(MIGRATIONS)):
            with connection:
                connection.execute(MIGRATIONS[index])
                connection.execute(f"PRAGMA user_version = {index + 1}")
    finally:
        connection.close()
