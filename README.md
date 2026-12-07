# Angular CCTV

Aplicação de monitoramento de câmeras em tempo real para redes locais.

## Funcionalidades

- Streaming RTSP de câmeras/DVR para o navegador em tempo real.
- Backend FastAPI com endpoint WebSocket por câmera e compartilhamento de captura (`broadcast`) entre múltiplos clientes conectados.
- Captura de vídeo com OpenCV em thread dedicada por canal ativo, com descarte de frames pendentes para evitar acúmulo de latência em clientes lentos.
- Codificação segura de credenciais RTSP (`URL encoding`) e suporte dinâmico a múltiplos canais (`channel_N`) via `.env`.
- Frontend Angular 21 (Standalone + Signals + OnPush) com dashboard CCTV responsivo e acessível (ARIA).
- Alternância instantânea entre os modos **Grade (2x2)** e **Foco (1x1)** via CSS Grid, preservando as instâncias dos cards e mantendo as conexões WebSocket ativas sem interrupção de vídeo.
- Renderização de vídeo em `<canvas>` otimizada com `createImageBitmap` e contexto 2D sem canal alfa (`{ alpha: false }`), preenchendo integralmente a área `640x360` (16:9) do card.
- Feedback visual detalhado de estado por câmera (`Ao vivo`, `Conectando...`, `Reconectando X/4`, `Sem sinal`, `Câmera inativa`).
- Áudio RTSP por câmera capturado pelo **ffmpeg** no backend (um processo por câmera, apenas áudio). Cada card tem o botão **Ativar som / Mutar**; somente uma câmera toca por vez, para que áudios de URLs diferentes nunca se misturem.
- Reconexão automática com backoff exponencial (interrompida imediatamente em canais não configurados — código `1008`) e keepalive (`ping`) periódico no WebSocket.
- Testes unitários automatizados no frontend (`Vitest`).

## Stack

**Backend**

- Python 3.11+ ou superior
- FastAPI
- Uvicorn
- OpenCV headless
- WebSockets
- python-dotenv

**Frontend**

- Angular 21
- TypeScript
- RxJS
- Signals
- Vitest

## Como funciona

1. O frontend conecta em `ws://localhost:8000/ws/camera/{camera_id}` apenas para as câmeras com `streamEnabled: true`.
2. O backend valida o `camera_id` contra os canais configurados no `.env` (fechando com código `1008` caso o canal não exista ou `1011` em erro de configuração).
3. Para a primeira conexão de uma câmera, o backend inicia uma thread dedicada de captura RTSP.
4. O OpenCV lê os frames do DVR, redimensiona na captura do **backend para `640x480`** e codifica em JPEG (descartando envios intermediários caso o envio anterior ainda esteja em andamento).
5. Os bytes JPEG são enviados pelo WebSocket para todos os clientes conectados àquela câmera.
6. O **frontend** recebe os blobs binários, gera `ImageBitmap` de forma assíncrona e desenha o frame preenchendo todo o **`<canvas>` de `640x360` (proporção 16:9)** do card da câmera.
7. Quando o usuário alterna entre os modos **Grade (2x2)** e **Foco (1x1)**, o layout é reorganizado via CSS Grid sem destruir os componentes, mantendo os streams abertos continuamente.
8. Quando não há mais clientes conectados a uma câmera, a thread de captura RTSP é encerrada automaticamente.

## Estrutura

```text
.
|-- backend/
|   |-- requirements.txt
|   |-- .env.example
|   `-- src/
|       |-- app.py
|       |-- config/
|       |-- middlewares/
|       |-- routes/
|       |-- services/
|       `-- w_sockets/
`-- frontend/
    |-- package.json
    `-- src/app/
        |-- core/
        |   |-- constants/
        |   |-- models/
        |   `-- services/
        `-- features/monitoring/
            |-- monitoring.page.*
            `-- components/
                |-- command-header/
                |-- monitoring-toolbar/
                |-- camera-grid/
                `-- camera-card/
```

## Pré-requisitos

- Python 3.11+ ou superior
- **ffmpeg** instalado e disponível no `PATH` (ex.: `brew install ffmpeg` no macOS, `winget install ffmpeg` no Windows)
- Node.js compativel com Angular 21
- npm ou yarn
- DVR/camera com acesso RTSP na rede local
- Credenciais de acesso ao DVR

## Configuração do backend

Entre na pasta do backend e crie o arquivo de ambiente a partir do exemplo de `.env.example`:

Edite em `backend/.env` com as credenciais do seu DVR:

```env
user=seu_usuario
password=sua_senha
ip_address=seu_ip (ex: 192.168.0.100)
channel_1=1
channel_2=2
```

As variaveis `channel_1` e `channel_2` definem os IDs que o frontend deve usar ao conectar no WebSocket. Com a configuracao acima, os endpoints serao:

```text
ws://localhost:8000/ws/camera/1
ws://localhost:8000/ws/camera/2
...
```

Cada câmera também tem seu endpoint de áudio (PCM s16le, 16 kHz, mono), aberto apenas enquanto o som daquela câmera está ativo:

```text
ws://localhost:8000/ws/audio/1
...
```

> Você pode adicionar quantos canais quiser, basta criar novas variaveis `channel_N` no `.env` e atualizar o frontend com os mesmos IDs.

---

### A URL RTSP atual é montada em `backend/src/config/conection.py` no formato

```text
rtsp://usuario:senha@ip_do_dvr:554/cam/realmonitor?channel={channel}&subtype=0
```

## Se o seu DVR usa outro padrão de RTSP, altere esse arquivo para o formato exigido pelo fabricante

### Atualmente o projeto foi testado com os seguintes DVRs

| Fabricante | Modelo | URL RTSP |
|------------|--------|-----------|
| Intelbras | MHDX-1116 | rtsp://usuario:senha@ip_do_dvr:554/cam/realmonitor?channel={channel}&subtype=0 |
| ICSee | X6-WEQ | rtsp://usuario:senha@ip_do_dvr:554/12/ |

## Rodando o backend

Linux/macOS:

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cd src
python3 app.py
```

Windows PowerShell:

```powershell
cd backend
py -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd src
python3 app.py
```

O backend ficará disponivel em:

```text
http://127.0.0.1:8000
```

## Rodando o frontend

Em outro terminal, rode o frontend.

Linux/macOS:

```bash
cd frontend
npm install
npm start
```

Windows PowerShell:

```powershell
cd frontend
npm install
npm start
```

Acesse:

```text
http://localhost:4200
```

Por padrao, o frontend procura o backend WebSocket na porta `8000`, definida em:

```text
frontend/src/app/core/constants/websocket.constants.ts
```

## Configurando cameras no frontend

As cameras exibidas no dashboard ficam em:

```text
frontend/src/app/core/constants/camera.constants.ts
```

Exemplo:

```ts
export const DEFAULT_CAMERAS = [
  {
    id: '1',
    label: 'Camera 01',
    // Altere para o nome do local da camera
    zone: 'Entrada principal',
    streamEnabled: true,
  },
];
```

O `id` precisa bater com o canal configurado no backend. Se `streamEnabled` estiver como `false`, o card aparece como canal inativo e nao tenta abrir o WebSocket.

## Tamanhos de Tela de Captura (Backend vs Frontend)

| Camada | Dimensão Padrão | Proporção | Onde Configurar | Comportamento |
|--------|-----------------|-----------|-----------------|---------------|
| **Backend (Captura OpenCV)** | **`640x480`** | `4:3` | `backend/src/services/camera_service.py` (`cv2.resize(frame, (640, 480))`) | Redimensiona o frame bruto do RTSP antes de comprimir em JPEG para transmissão via WebSocket. |
| **Frontend (Canvas do Card)** | **`640x360`** | `16:9` | `frontend/src/app/core/constants/camera.constants.ts` (`CAMERA_CANVAS_WIDTH` / `CAMERA_CANVAS_HEIGHT`) | Desenha o frame recebido (`drawImage`) preenchendo 100% da área `640x360` do card da câmera. |

## Endpoint WebSocket

```text
GET /ws/camera/{camera_id}
```

Exemplo:

```text
ws://localhost:8000/ws/camera/1
```

O backend envia frames JPEG em mensagens binárias. O cliente mantém a conexão viva enviando mensagens `ping` periodicamente.

## Executando os testes

**Frontend (Vitest):**

```bash
cd frontend
npm test -- --watch=false
```
