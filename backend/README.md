# Angular CCTV - Backend

Backend FastAPI para streaming de vídeo RTSP de câmeras DVR via WebSocket para o frontend Angular.

## 🚀 Tecnologias

- **FastAPI** - Framework web assíncrono
- **Uvicorn** - Servidor ASGI
- **WebSockets** - Streaming em tempo real
- **OpenCV** - Captura e processamento de frames RTSP
- **python-dotenv** - Gerenciamento de variáveis de ambiente
- **Pydantic** - Validação de dados

## 📁 Estrutura do Projeto

```text
backend/
├── src/
│   ├── app.py                 # Entry point FastAPI
│   ├── config/
│   │   └── conection.py       # Configuração de URLs RTSP via .env
│   ├── middlewares/
│   │   └── cors.py            # Configuração CORS
│   ├── routes/
│   │   └── camera_routes.py   # Rotas WebSocket para streaming
│   ├── services/
│   │   └── camera_service.py  # Captura e broadcast de frames RTSP
│   └── w_sockets/
│       └── RTSP.py            # Protocolo WebSocket para streaming
├── requirements.txt
├── .env.example
└── backup_old/
    └── RTSP.py                # Versão antiga (backup)
```

## ⚙️ Configuração

### 1. Variáveis de Ambiente

Crie um arquivo `.env` na raiz do backend com as credenciais e canais RTSP:

```env
# Credenciais RTSP
user=seu_usuario
password=senha_segura

# Endereço IP e porta do DVR
ip_address=ip_do_dvr

# Canais RTSP configurados (descomente os canais disponíveis)
channel_1=1
channel_2=2
# channel_3=3
# channel_4=4
```

**Nota:** Cada canal RTSP e sua respectiva URL devem ser configurados de acordo com o modelo do seu DVR no arquivo `.env`.

### 2. Instalação de Dependências

```bash
# Criar ambiente virtual (recomendado)
python -m venv venv
source venv/bin/activate  # Linux/Mac
# ou
venv\Scripts\activate     # Windows

# Instalar dependências
pip install -r requirements.txt
```

### 3. Executar o Servidor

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
ws://127.0.0.1:8000/ws/camera/{camera_id}
```

- `camera_id`: ID do canal configurado no `.env` (ex: `1`, `2`)
- Envia frames JPEG via `WebSocket.send_bytes()`
- Conexão mantida aberta via `receive_text()` (heartbeat)
- Variáveis `channel_N` permitem configurar canais adicionais sem alterar o backend.
- Falhas de captura encerram o WebSocket com código `1011`, permitindo reconexão pelo frontend.
- Clientes lentos têm prazo de 5 segundos por envio; frames intermediários são descartados para evitar acúmulo.

### Fluxo de Dados

1. Frontend conecta via WebSocket em `/ws/camera/{camera_id}`
2. `RTSP_Protocol.connect()` aceita conexão e inicia thread de captura se for o primeiro cliente
3. `CameraService.start_capture()` abre stream RTSP com OpenCV
4. Loop de captura: lê frame → redimensiona (640x480) → codifica JPEG → broadcast para WebSockets
5. Quando último cliente desconecta, thread de captura é finalizada

## 🔧 Configuração Avançada

### Alterar URL RTSP

Edite `src/config/conection.py` na linha da URL:

```python
# Exemplo para DVR Intelbras
urls[channel] = f"rtsp://usuario:senha@ip_do_dvr:554/cam/realmonitor?channel={channel}&subtype=0"

# Exemplo para DVR ICSee
urls[channel] = f"rtsp://usuario:senha@ip_do_dvr:554/{channel}/"
```

### Ajustes personalizados para resolução do frame (Tamanho de Captura)

- **No Backend (`src/services/camera_service.py`):** Os frames RTSP são redimensionados por padrão para **`640x480`**:

```python
frame = cv2.resize(frame, (640, 480))  # Altere largura/altura da captura no backend
```

- **No Frontend (`frontend/src/app/core/constants/camera.constants.ts`):** O `<canvas>` de cada card possui tamanho **`640x360` (`16:9`)** e renderiza o frame recebido preenchendo toda a área do card.

### Qualidade JPEG

```python
_, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 70])  # 0-100
```

## 📦 Dependências Principais

| Pacote | Versão | Uso |
|--------|--------|-----|
| fastapi | 0.137+ | Framework web |
| uvicorn | 0.49+ | Servidor ASGI |
| opencv-python-headless | 4.13+ | Captura RTSP/OpenCV |
| websockets | 16.0 | WebSocket client/server |
| python-dotenv | 1.2+ | Variáveis .env |
| pydantic | 2.13+ | Validação |

## 🐛 Troubleshooting

| Problema | Solução |
|----------|---------|
| `Não foi possível abrir a câmera` | Verifique IP, credenciais, porta 554 e canal no `.env` |
| `RTSP URL inválida` | Confira formato da URL em `conection.py` para seu modelo de DVR |
| Frame não chega no frontend | Verifique CORS, firewall porta 8000, e console do navegador |
| Alto uso de CPU | Reduza resolução/fps no `camera_service.py` |
| Múltiplos clientes travam | Verifique se `stop_event` está sendo limpo corretamente no `disconnect` |

## 📝 Logs

Logs são configurados via `logging.basicConfig(level=logging.INFO)` em `camera_service.py`. Ajuste para `DEBUG` para mais detalhes. As mensagens da aplicação não incluem a URL RTSP com credenciais.

## 🔗 Frontend

Frontend Angular em `../frontend/` - consulte `../frontend/README.md` para instruções.
