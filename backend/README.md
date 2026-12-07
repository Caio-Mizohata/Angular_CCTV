# Angular CCTV - Backend

Backend FastAPI para streaming de vídeo RTSP de câmeras DVR via WebSocket para o frontend Angular.

## 🚀 Tecnologias

- **FastAPI** - Framework web assíncrono
- **Uvicorn** - Servidor ASGI
- **WebSockets** - Streaming em tempo real
- **OpenCV** - Captura e processamento de frames RTSP
- **ffmpeg** - Captura do áudio RTSP
- **SQLite** (`sqlite3` nativo) - Cadastro das câmeras
- **Pydantic** - Validação de dados

## 📁 Estrutura do Projeto

```text
backend/
├── src/
│   ├── app.py                 # Entry point FastAPI (inicializa o banco no startup)
│   ├── config/
│   │   └── logging_config.py  # Formato e cores dos logs
│   ├── database/
│   │   ├── connection.py      # Conexão SQLite, migrações e permissões do arquivo
│   │   └── camera_repository.py  # CRUD da tabela cameras
│   ├── schemas/
│   │   └── camera_schemas.py  # Validação (Pydantic) e máscara da senha na resposta
│   ├── middlewares/
│   │   ├── cors.py            # CORS restrito às origens do frontend
│   │   └── origin_guard.py    # Recusa HTTP/WebSocket de origens não permitidas
│   ├── routes/
│   │   ├── camera_api.py      # API REST /api/cameras
│   │   └── camera_routes.py   # Rotas WebSocket para streaming
│   ├── services/
│   │   ├── camera_service.py  # Captura e broadcast de frames RTSP
│   │   └── audio_service.py   # Captura de áudio via ffmpeg
│   └── w_sockets/
│       ├── camera_lookup.py   # Busca no banco a URL RTSP da câmera pedida
│       ├── RTSP.py            # Protocolo WebSocket para streaming de vídeo
│       └── audio.py           # Protocolo WebSocket para áudio
├── data/                      # cctv.db (criado automaticamente, fora do git)
├── tests/
│   └── test_cameras.py        # Testes da API, do banco e dos WebSockets
├── requirements.txt
└── backup_old/
    └── RTSP.py                # Versão antiga (backup)
```

## ⚙️ Configuração

As câmeras são cadastradas pelo frontend (menu **Configurações**) e gravadas em SQLite (`sqlite3`, da biblioteca padrão do Python) em `backend/data/cctv.db`. O arquivo e as tabelas são criados no startup; para usar outro caminho, defina `CCTV_DB_PATH`. O arquivo recebe permissão `600`, mas não é criptografado.

| Variável | Padrão | Uso |
|----------|--------|-----|
| `CCTV_DB_PATH` | `backend/data/cctv.db` | Caminho do banco SQLite |
| `CCTV_ALLOWED_ORIGINS` | — | Origens extras do frontend, separadas por vírgula |
| `CCTV_LOG_LEVEL` | `INFO` | Nível dos logs (`DEBUG`, `INFO`, `WARNING`...) |

### 1. Instalação de Dependências

Requer Python 3.11+ e o **ffmpeg** no `PATH` (usado no áudio; ex.: `brew install ffmpeg`).

```bash
# Criar ambiente virtual (recomendado)
python -m venv venv
source venv/bin/activate  # Linux/Mac
# ou
venv\Scripts\activate     # Windows

# Instalar dependências
pip install -r requirements.txt
```

### 2. Executar o Servidor

```bash
# Desenvolvimento (com auto-reload)
uvicorn app:app --app-dir src --reload --host 127.0.0.1 --port 8000

# Ou direto pelo Python
python src/app.py
```

O servidor inicia em `http://127.0.0.1:8000`

## 🔌 Endpoints

### WebSocket Streaming

```
ws://127.0.0.1:8000/ws/camera/{id}
ws://127.0.0.1:8000/ws/audio/{id}
```

- `id`: id da câmera no banco. A URL RTSP é lida do banco e nunca trafega pelo navegador.
- Câmera inexistente ou desativada → fechamento com `1008`.
- Clientes com a mesma URL compartilham a mesma captura. Nos logs a captura aparece por um hash curto da URL, nunca pela URL.
- Envia frames JPEG via `WebSocket.send_bytes()`
- Conexão mantida aberta via `receive_text()` (heartbeat)
- Falhas de captura encerram o WebSocket com código `1011`, permitindo reconexão pelo frontend.
- Clientes lentos têm prazo de 5 segundos por envio; frames intermediários são descartados para evitar acúmulo.

### API REST

- `GET /api/cameras`, `POST /api/cameras`, `PATCH /api/cameras/{id}`, `DELETE /api/cameras/{id}`.
- A resposta traz a URL com a senha trocada por `****` (`mask_rtsp_url`). Só `rtsp://`/`rtsps://` são aceitas (`422` caso contrário).

### Fluxo de Dados

1. Frontend conecta via WebSocket em `/ws/camera/{id}`
2. `resolve_camera_url()` busca a URL no banco; `RTSP_Protocol.connect()` inicia a thread de captura se for o primeiro cliente daquela URL
3. `CameraService.start_capture()` abre stream RTSP com OpenCV
4. Loop de captura: lê frame → redimensiona (640x480) → codifica JPEG → broadcast para WebSockets
5. Quando último cliente desconecta, thread de captura é finalizada

## 🔒 Origens permitidas (CORS)

A API e os WebSockets só aceitam páginas abertas na porta **4200** (o `ng serve`) em `localhost`, `127.0.0.1` ou num IP de rede privada (`10.x`, `172.16–31.x`, `192.168.x`). Qualquer outra origem recebe `403`, inclusive em WebSockets, que o navegador não protege com CORS. Requisições sem cabeçalho `Origin` (curl, scripts) continuam aceitas.

Se o frontend for servido em outro endereço/porta, adicione a origem:

```bash
CCTV_ALLOWED_ORIGINS=http://meu-servidor:8080,https://cctv.exemplo.com python src/app.py
```

## 🧪 Testes

```bash
venv/bin/python -m unittest discover -s tests
```

## 🔧 Configuração Avançada

### Ajustes personalizados para resolução do frame (Tamanho de Captura)

- **No Backend (`src/services/camera_service.py`):** Os frames RTSP são redimensionados por padrão para **`640x480`**:

```python
frame = cv2.resize(frame, (640, 480))  # Altere largura/altura da captura no backend
```

- **No Frontend (`frontend/src/app/core/constants/camera.constants.ts`):** O `<canvas>` de cada card possui tamanho **`640x360` (`16:9`)** e renderiza o frame recebido preenchendo toda a área do card.

### Qualidade JPEG

```python
encoded, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 80])  # 0-100
```

## 📦 Dependências Principais

| Pacote | Versão | Uso |
|--------|--------|-----|
| fastapi | 0.137+ | Framework web |
| uvicorn | 0.49+ | Servidor ASGI |
| opencv-python-headless | 4.13+ | Captura RTSP/OpenCV |
| websockets | 16.0 | WebSocket client/server |
| pydantic | 2.13+ | Validação |

## 🐛 Troubleshooting

| Problema | Solução |
|----------|---------|
| `Não foi possível abrir a câmera` | Verifique IP, credenciais, porta 554 e caminho na URL cadastrada no frontend |
| `Câmera inexistente ou desativada` | O id pedido não está no banco ou a câmera foi desativada nas Configurações |
| `Requisição recusada da origem ...` (403) | Frontend fora de `:4200`/rede local: adicione a origem em `CCTV_ALLOWED_ORIGINS` |
| Botão de som mostra "Sem áudio" | ffmpeg ausente no `PATH`, câmera sem áudio, ou página fora de `https`/`localhost` (o navegador bloqueia o `AudioWorklet`) |
| Frame não chega no frontend | Verifique CORS, firewall porta 8000, e console do navegador |
| Alto uso de CPU | Reduza resolução/fps no `camera_service.py` |
| Múltiplos clientes travam | Verifique se `stop_event` está sendo limpo corretamente no `disconnect` |

## 📝 Logs

Configurados em `src/config/logging_config.py`, no estilo do Django/Flask, com cores quando a saída é um terminal:

```text
[06/Dec/2026 22:33:22] INFO     uvicorn         Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)
[06/Dec/2026 22:33:22] "GET /api/cameras HTTP/1.1" 200  127.0.0.1:56387
[06/Dec/2026 22:33:22] "WS /ws/camera/83623c17-…" [accepted]  127.0.0.1:56390
[06/Dec/2026 22:33:22] ERROR    camera_service  Não foi possível abrir a câmera 66aa82499919
```

- Nível: `CCTV_LOG_LEVEL=DEBUG` (padrão `INFO`). Em `DEBUG` aparecem também os eventos `connection open/closed` do uvicorn.
- Cores: desligadas automaticamente fora de terminal ou com `NO_COLOR=1`.
- As câmeras aparecem nos logs por um hash curto da URL, nunca pela URL. Os logs nativos do OpenCV/FFmpeg, que poderiam expor a URL, ficam silenciados.
