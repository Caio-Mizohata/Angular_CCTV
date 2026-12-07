# Angular CCTV

Painel web para acompanhar câmeras e DVRs da rede local em tempo real, com vídeo e áudio direto no navegador.

<!-- TODO: adicionar captura de tela do dashboard, ex.: ![Dashboard](docs/dashboard.png) -->

## Início rápido

### Pré-requisitos

- Python 3.11+
- **ffmpeg** instalado e disponível no `PATH` (ex.: `brew install ffmpeg` no macOS, `winget install ffmpeg` no Windows)
- Node.js 20.19+, 22.12+ ou 24+ (exigido pelo Angular 21)
- npm
- DVR/câmera com acesso RTSP na rede local

### 1. Backend

Linux/macOS:

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cd src
python3 app.py
```

Windows (PowerShell):

```powershell
cd backend
py -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd src
python app.py
```

O backend fica disponível em `http://localhost:8000`.

### 2. Frontend

Em outro terminal (mesmos comandos em Linux, macOS e Windows):

```bash
cd frontend
npm install
npm start
```

Acesse `http://localhost:4200`.

### 3. Cadastrar as câmeras

1. Clique em **Configurações** (ao lado dos botões Grade/Foco).
2. Informe a **URL RTSP** completa da câmera (e, opcionalmente, um nome) e clique em **Adicionar**. A câmera aparece na tela na hora.
3. Na mesma janela é possível renomear, trocar a URL, desativar (sem remover) ou remover cada câmera.

Para trocar a URL (ou a senha), digite a URL completa nova no campo da câmera; deixar em branco mantém a atual.

#### Exemplos de URL RTSP por fabricante

Testado com os seguintes DVRs (troque `{channel}` pelo número do canal):

| Fabricante | Modelo | URL RTSP |
|------------|--------|----------|
| Intelbras | MHDX-1116 | `rtsp://usuario:senha@ip_do_dvr:554/cam/realmonitor?channel={channel}&subtype=0` |
| ICSee | X6-WEQ | `rtsp://usuario:senha@ip_do_dvr:554/12/` |

## Funcionalidades

- Vídeo ao vivo de quantas câmeras RTSP você quiser, cadastradas pela própria interface.
- Dois modos de exibição, com troca instantânea e sem interromper o vídeo:
  - **Grade:** todas as câmeras em 2 colunas.
  - **Foco:** uma câmera em destaque e as demais em miniatura na lateral.
- Áudio por câmera com o botão **Ativar som / Mutar**; só uma câmera toca por vez, para os áudios não se misturarem.
- Status de cada câmera: `Ao vivo`, `Conectando...`, `Reconectando X/4`, `Sem sinal`, `Câmera inativa`.
- Reconexão automática quando a câmera cai.
- Câmeras salvas no servidor: a lista vale para qualquer navegador que acesse o sistema.
- A senha das câmeras nunca chega ao navegador.
- Interface responsiva e acessível (ARIA).

## Configuração

| Variável de ambiente | Padrão | Para que serve |
|----------------------|--------|----------------|
| `CCTV_DB_PATH` | `backend/data/cctv.db` | Caminho do banco SQLite com as câmeras. |
| `CCTV_ALLOWED_ORIGINS` | — | Origens extras aceitas pelo backend, separadas por vírgula (ex.: `http://192.168.0.10:8080`). |
| `CCTV_LOG_LEVEL` | `INFO` | Nível de log do backend (`DEBUG`, `INFO`, `WARNING`...). |

Outros ajustes ficam no código:

| O quê | Onde |
|-------|------|
| Porta do backend usada pelo frontend (`8000`) | `frontend/src/app/core/constants/websocket.constants.ts` |
| Endereço e porta em que o backend escuta | `backend/src/app.py` (`uvicorn.run(...)`) |
| Resolução da captura (`640x480`) | `backend/src/services/camera_service.py` |
| Tamanho do canvas do card (`640x360`) | `frontend/src/app/core/constants/camera.constants.ts` |

### Acesso por outros computadores da rede

Por padrão, o backend (`127.0.0.1`) e o frontend (`ng serve`) só aceitam conexões da própria máquina. Para abrir o painel de outro dispositivo da rede:

1. Em `backend/src/app.py`, troque `host='127.0.0.1'` por `host='0.0.0.0'`.
2. Inicie o frontend com `npm start -- --host 0.0.0.0`.
3. Acesse `http://<ip-da-maquina>:4200`.

O frontend se conecta ao backend no mesmo endereço da página, na porta `8000`. Origens na porta `4200` com IP de rede privada (`10.x`, `172.16–31.x`, `192.168.x`) já são aceitas; para outras, use `CCTV_ALLOWED_ORIGINS`.

> **Atenção:** o sistema não tem login. Qualquer pessoa que alcance as portas `4200` e `8000` vê as câmeras. Não exponha essas portas para a internet.

## Segurança

- A API devolve as URLs com a senha mascarada (`rtsp://usuario:****@host/...`) e os WebSockets usam só o id da câmera: a senha nunca chega ao navegador.
- As URLs completas ficam no SQLite (`backend/data/cctv.db`, criado na primeira execução e fora do git). O arquivo tem permissão `600` (só o usuário que roda o backend lê), mas o conteúdo **não é criptografado**.
- A API e os WebSockets só aceitam o frontend na porta `4200` em `localhost` ou IP de rede privada; outras origens recebem `403`.

## Arquitetura

```text
DVR/Câmera --RTSP--> Backend FastAPI (OpenCV + ffmpeg) --WebSocket--> Navegador (canvas + áudio)
                          |
                          +-- SQLite (URLs das câmeras)
```

### Stack

| Camada | Tecnologias |
|--------|-------------|
| Backend | Python 3.11+, FastAPI, Uvicorn, OpenCV (headless), ffmpeg, SQLite, WebSockets |
| Frontend | Angular 21 (Standalone, Signals, OnPush), TypeScript, RxJS, Vitest |

### Fluxo

1. O usuário cadastra as URLs RTSP em **Configurações**; o frontend envia para `/api/cameras`, que grava no SQLite.
2. A API devolve as câmeras com a senha mascarada. Para cada câmera ativa, o frontend abre um WebSocket informando só o **id**.
3. O backend busca a URL completa no banco (fecha com código `1008` se a câmera não existir ou estiver desativada). Na primeira conexão a uma URL, inicia uma thread de captura RTSP; clientes de câmeras com a mesma URL compartilham essa captura.
4. O OpenCV lê os frames, redimensiona para `640x480` e codifica em JPEG. Se o envio anterior ainda não terminou, o frame é descartado, para que clientes lentos não acumulem atraso.
5. O frontend recebe os JPEGs, gera `ImageBitmap` (`createImageBitmap`) e desenha no `<canvas>` do card (contexto 2D com `{ alpha: false }`).
6. O áudio segue em paralelo: um processo **ffmpeg** por câmera extrai só o áudio e envia PCM pelo WebSocket de áudio.
7. A troca entre Grade e Foco só reorganiza o CSS Grid; os componentes e as conexões continuam abertos.
8. Quando o último cliente de uma câmera desconecta, a captura é encerrada.

### Tamanho da imagem

| Camada | Dimensão | Proporção |
|--------|----------|-----------|
| Captura (backend) | `640x480` | 4:3 |
| Canvas do card (frontend) | `640x360` | 16:9 |

> **Atenção:** o frame 4:3 é desenhado esticado no canvas 16:9, então a imagem aparece **achatada na vertical**. Para evitar a distorção, use a mesma proporção nas duas camadas (ex.: capturar em `640x360`).

### Estrutura

```text
.
|-- backend/
|   |-- requirements.txt
|   |-- tests/
|   `-- src/
|       |-- app.py
|       |-- config/        # Logs
|       |-- database/      # SQLite (conexão, migrações, repositório)
|       |-- schemas/       # Validação da API e máscara de senha
|       |-- middlewares/   # CORS e filtro de origem
|       |-- routes/
|       |-- services/      # Captura de vídeo (OpenCV) e áudio (ffmpeg)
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
                |-- camera-settings/
                |-- camera-grid/
                `-- camera-card/
```

### API REST de câmeras

| Método | Rota | Corpo | Resposta |
|--------|------|-------|----------|
| `GET` | `/api/cameras` | — | Lista de câmeras |
| `POST` | `/api/cameras` | `{ "url": "rtsp://...", "label"?: "...", "streamEnabled"?: true }` | `201` + câmera criada |
| `PATCH` | `/api/cameras/{id}` | Qualquer combinação de `url`, `label`, `streamEnabled` | Câmera atualizada |
| `DELETE` | `/api/cameras/{id}` | — | `204` |

Cada câmera vem como `{ id, label, url, streamEnabled, urlRevision }`, com `url` mascarada. `urlRevision` aumenta quando a URL é trocada (o card usa para reconectar). Dados inválidos retornam `422`.

### Endpoints WebSocket

```text
ws://<host-do-frontend>:8000/ws/camera/{id}   # vídeo (frames JPEG)
ws://<host-do-frontend>:8000/ws/audio/{id}    # áudio (PCM s16le, 16 kHz, mono)
```

O backend envia mensagens binárias; o cliente envia `ping` periodicamente para manter a conexão viva. Se a conexão cair, o frontend tenta reconectar com intervalo crescente (até 4 tentativas), exceto quando recebe o código `1008`.

## Testes

Backend (unittest):

```bash
cd backend
venv/bin/python -m unittest discover -s tests
```

Frontend (Vitest):

```bash
cd frontend
npm test -- --watch=false
```

## Solução de problemas

| Sintoma | Causa provável | O que fazer |
|---------|----------------|-------------|
| Card mostra **Sem sinal** | URL RTSP errada, DVR inacessível ou credenciais inválidas | Teste a URL no VLC (`Mídia > Abrir fluxo de rede`) a partir da máquina do backend. |
| Card mostra **Câmera inativa** | Câmera desativada ou removida (código `1008`) | Reative a câmera em **Configurações**. |
| Botão de som não toca nada | ffmpeg não instalado ou fora do `PATH` | Rode `ffmpeg -version` no terminal do backend; o log mostra "Não foi possível executar o ffmpeg". |
| Requisições com erro `403` | Frontend aberto de uma origem não permitida | Use a porta `4200` ou adicione a origem em `CCTV_ALLOWED_ORIGINS`. |
| Não abre de outro computador | Backend/frontend escutando só em `127.0.0.1` | Veja [Acesso por outros computadores da rede](#acesso-por-outros-computadores-da-rede). |
