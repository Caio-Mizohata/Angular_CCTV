import os
from pathlib import Path
from urllib.parse import quote

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

def get_urls_config() -> dict[str, str]:
    user = os.getenv("user")
    password = os.getenv("password")
    ip_address = os.getenv("ip_address")

    if not all([user, password, ip_address]):
        raise ValueError("Configuração de câmera incompleta: user, password e ip_address são obrigatórios.")

    credentials = f"{quote(user, safe='')}:{quote(password, safe='')}"
    return {
        channel: f"rtsp://{credentials}@{ip_address}:554/cam/realmonitor?channel={quote(channel, safe='')}&subtype=0"
        for key, channel in os.environ.items()
        if key.startswith("channel_") and key[8:].isdigit() and channel
    }
