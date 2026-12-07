<div align="center">

# Angular CCTV

**Painel web para monitoramento de câmeras e DVRs RTSP em tempo real na rede local, com vídeo ao vivo, áudio sob demanda e tela cheia direto no navegador.**

<p>
  <img src="https://img.shields.io/badge/Angular_21-DD0031?style=for-the-badge&logo=angular&logoColor=white" alt="Angular 21" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/RxJS-B7178C?style=for-the-badge&logo=reactivex&logoColor=white" alt="RxJS" />
  <img src="https://img.shields.io/badge/SCSS-CC6699?style=for-the-badge&logo=sass&logoColor=white" alt="SCSS" />
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
  <img src="https://img.shields.io/badge/Python_3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.11+" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/OpenCV-5C3EE8?style=for-the-badge&logo=opencv&logoColor=white" alt="OpenCV" />
  <img src="https://img.shields.io/badge/FFmpeg-007808?style=for-the-badge&logo=ffmpeg&logoColor=white" alt="FFmpeg" />
  <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Pydantic-E92063?style=for-the-badge&logo=pydantic&logoColor=white" alt="Pydantic" />
</p>

[Interface em ação](#interface-em-ação) •
[Funcionalidades](#funcionalidades) •
[Início rápido](#início-rápido) •
[Configuração](#configuração) •
[Acesso na rede local](#acesso-por-outros-dispositivos-da-rede) •
[Arquitetura](#arquitetura) •
[Solução de problemas](#solução-de-problemas)

</div>

---

## Interface em ação

### Desktop

| Modo Grade | Modo Foco |
| :---: | :---: |
| ![Painel Angular CCTV no Desktop — Grade](frontend/public/images/desktop/camera_desktop.webp) | ![Painel Angular CCTV no Desktop — Foco](frontend/public/images/desktop/desktop_focus.png) |

### Tablet e Mobile

| Tablet (Grade) | Tablet (Foco) | Mobile |
| :---: | :---: | :---: |
| <img src="frontend/public/images/tablet/camera_tablet.webp" alt="Painel Angular CCTV no Tablet — Grade" width="320" /> | <img src="frontend/public/images/tablet/tablet_focus.webp" alt="Painel Angular CCTV no Tablet — Foco" width="320" /> | <img src="frontend/public/images/mobile/camera_mobile.webp" alt="Painel Angular CCTV no Mobile" width="180" /> |

## Visão geral

O **Angular CCTV** conecta-se a câmeras IP e DVRs via **RTSP**, decodifica vídeo (OpenCV) e áudio (FFmpeg) no backend FastAPI e transmite os fluxos via **WebSocket** para uma interface responsiva em Angular 21. As URLs e credenciais das câmeras ficam armazenadas apenas no servidor (SQLite) e nunca são expostas em texto claro ao navegador.

## Funcionalidades

- **Monitoramento multi-câmera em tempo real:** cadastre, renomeie, edite, desative ou remova câmeras RTSP diretamente pela interface.
- **Modos de visualização sem reconexão:**
  - **Grade:** todas as câmeras distribuídas em 2 colunas (1 coluna em telas menores).
  - **Foco:** câmera principal centralizada no topo e as demais em faixa horizontal rolável abaixo, sem interromper os WebSockets ao alternar.
- **Tela cheia por câmera:** botão **Tela cheia** em cada card usando a Fullscreen API nativa com fallback automático em CSS (compatível com iOS Safari) e saída via `Esc`.
- **Áudio sob demanda:** botão **Ativar som / Mutar** por câmera (apenas uma câmera toca por vez), com `AudioWorklet` em contextos seguros (`localhost`/HTTPS) e fallback via `AudioBufferSourceNode` para acesso HTTP na rede local.
- **Resiliência de conexão:** status por câmera (`Ao vivo`, `Conectando...`, `Reconectando X/4`, `Sem sinal`, `Câmera inativa`), reconexão automática com backoff e botão manual **Reconectar**.
- **Design responsivo e acessível:** interface adaptada para desktop, tablet e celular, com foco em acessibilidade (ARIA) e senhas mascaradas na API.

## Início rápido

### Pré-requisitos

- **Python 3.11+**
- **ffmpeg** instalado e disponível no `PATH` (ex.: `winget install ffmpeg` no Windows, `brew install ffmpeg` no macOS)
- **Node.js 20.19+, 22.12+ ou 24+** (exigido pelo Angular 21) e **npm**
- Câmera IP ou DVR com acesso **RTSP** na rede local

### 1. Backend

<details open>
<summary><strong>Windows (PowerShell)</strong></summary>

```powershell
cd backend
py -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd src
python app.py
```

</details>

<details>
<summary><strong>Linux / macOS</strong></summary>

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cd src
python3 app.py
```

</details>

O backend fica disponível em `http://localhost:8000`.

### 2. Frontend

Em outro terminal (Linux, macOS e Windows):

```bash
cd frontend
npm install
npm start
```

Acesse o painel em `http://localhost:4200`.

### 3. Cadastrar câmeras

1. Clique em **Configurações** na barra superior.
2. Informe a **URL RTSP** completa da câmera (e, opcionalmente, um nome) e clique em **Adicionar**.
3. Na mesma janela é possível renomear, atualizar a URL, desativar temporariamente ou remover cada câmera.

<p align="center">
  <img src="frontend/public/images/settings/config.webp" alt="Modal de configurações de câmeras" width="600" />
</p>

> **Dica:** para trocar a URL (ou a senha) de uma câmera já cadastrada, digite a nova URL completa no campo correspondente; deixar em branco mantém a URL atual.

#### Exemplos de URL RTSP testados

Substitua `{channel}` pelo número do canal do DVR:

| Fabricante | Modelo | URL RTSP |
| --- | --- | --- |
| Intelbras | MHDX-1116 | `rtsp://usuario:senha@ip_do_dvr:554/cam/realmonitor?channel={channel}&subtype=0` |
| ICSee | X6-WEQ | `rtsp://usuario:senha@ip_do_dvr:554/12/` |

## Configuração

### Variáveis de ambiente (backend)

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `CCTV_DB_PATH` | `backend/data/cctv.db` | Caminho do banco SQLite com as câmeras cadastradas. |
| `CCTV_ALLOWED_ORIGINS` | — | Origens extras aceitas pelo backend, separadas por vírgula (ex.: `http://192.168.0.10:8080`). |
| `CCTV_LOG_LEVEL` | `INFO` | Nível de log do backend (`DEBUG`, `INFO`, `WARNING`, `ERROR`). |

### Ajustes no código

| O quê | Arquivo |
| --- | --- |
| Porta do backend usada pelo frontend (`8000`) | `frontend/src/app/core/constants/websocket.constants.ts` |
| Endereço e porta em que o backend escuta | `backend/src/app.py` (`uvicorn.run(...)`) |
| Resolução da captura (`640x480`) e timeout RTSP | `backend/src/services/camera_service.py` |
| Dimensão do canvas do card (`640x360`) | `frontend/src/app/core/constants/camera.constants.ts` |

## Acesso por outros dispositivos da rede

Por padrão, backend (`127.0.0.1`) e frontend (`ng serve`) aceitam conexões apenas da própria máquina. Para liberar acesso temporário para celulares, tablets e outros computadores da rede local sem alterar arquivos:

1. **Backend** (a partir de `backend/src` com o `venv` ativo):
   ```bash
   uvicorn app:app --host 0.0.0.0 --port 8000
   ```
2. **Frontend** (em outro terminal):
   ```bash
   cd frontend
   npm start -- --host 0.0.0.0
   ```
3. Abra `http://<ip-da-maquina>:4200` no dispositivo desejado.

O frontend se conecta automaticamente ao backend no mesmo endereço da página, na porta `8000`. Origens na porta `4200` com IP de rede privada (`10.x`, `172.16–31.x`, `192.168.x`) já são liberadas por padrão; para outras origens, utilize `CCTV_ALLOWED_ORIGINS`.

> **Atenção:** o sistema não possui autenticação. Qualquer dispositivo com acesso às portas `4200` e `8000` poderá visualizar e gerenciar as câmeras. Não exponha essas portas para a internet.

## Segurança

- A API REST devolve as URLs com a senha mascarada (`rtsp://usuario:****@host/...`) e os WebSockets trafegam apenas o `id` da câmera: a senha nunca chega ao navegador.
- As URLs completas ficam salvas no SQLite (`backend/data/cctv.db`, fora do git) com permissão `600` (leitura restrita ao usuário do processo), **sem criptografia em repouso**.
- API e WebSockets aceitam apenas o frontend na porta `4200` em `localhost` ou IP de rede privada; outras origens recebem `403`.

## Arquitetura

```mermaid
flowchart LR
  DVR["DVR / Câmeras IP"] -- "RTSP (TCP)" --> API["Backend FastAPI\n(OpenCV + FFmpeg)"]
  API <--> DB[("SQLite\nURLs das câmeras")]
  API -- "WebSocket Vídeo (JPEG)\nWebSocket Áudio (PCM)" --> UI["Frontend Angular 21\n(Canvas + Web Audio)"]
```

### Fluxo de dados

1. O usuário cadastra as URLs RTSP em **Configurações**; o frontend persiste via `/api/cameras` no SQLite.
2. Para cada câmera ativa, o frontend abre um WebSocket enviando apenas o `id` da câmera.
3. O backend consulta a URL completa no banco (fechando com código `1008` caso inexistente ou desativada) e inicia uma thread de captura compartilhada entre clientes da mesma URL.
4. O OpenCV lê e redimensiona os frames (`640x480`), codifica em JPEG e descarta quadros intermediários enquanto o envio anterior está em andamento para evitar acúmulo de latência.
5. O frontend decodifica com `createImageBitmap` e desenha no `<canvas>` de cada card.
6. Em paralelo, um processo **ffmpeg** sob demanda extrai o áudio em PCM (`s16le`, `16 kHz`, mono) e envia pelo WebSocket de áudio.
7. Quando o último cliente de uma câmera desconecta, a captura correspondente é encerrada automaticamente.

> **Nota:** a captura no backend usa `640x480` (4:3) enquanto o `<canvas>` do card usa `640x360` (16:9). Para evitar achatamento vertical em câmeras 4:3, ajuste ambas as camadas para a mesma proporção.

### Estrutura do projeto

```text
.
├── backend/
│   ├── requirements.txt
│   ├── tests/
│   └── src/
│       ├── app.py
│       ├── config/        # Logs
│       ├── database/      # SQLite (conexão, migrações, repositório)
│       ├── schemas/       # Validação Pydantic e máscara de senha
│       ├── middlewares/   # CORS e filtro de origem
│       ├── routes/        # Endpoints REST e WebSocket
│       ├── services/      # Captura de vídeo (OpenCV) e áudio (FFmpeg)
│       └── w_sockets/     # Gerenciamento de conexões
└── frontend/
    ├── package.json
    └── src/app/
        ├── core/
        │   ├── constants/
        │   ├── models/
        │   └── services/  # WebSockets, áudio (Worklet + fallback) e estado
        └── features/monitoring/
            ├── monitoring.page.*
            └── components/
                ├── command-header/
                ├── monitoring-toolbar/
                ├── camera-settings/
                ├── camera-grid/
                └── camera-card/
```

### API REST e WebSockets

| Método | Rota | Corpo | Resposta |
| --- | --- | --- | --- |
| `GET` | `/api/cameras` | — | Lista de câmeras (URL mascarada) |
| `POST` | `/api/cameras` | `{ "url": "rtsp://...", "label"?: "...", "streamEnabled"?: true }` | `201` + câmera criada |
| `PATCH` | `/api/cameras/{id}` | Qualquer combinação de `url`, `label`, `streamEnabled` | Câmera atualizada |
| `DELETE` | `/api/cameras/{id}` | — | `204` |

```text
ws://<host-do-frontend>:8000/ws/camera/{id}   # vídeo (frames JPEG binários)
ws://<host-do-frontend>:8000/ws/audio/{id}    # áudio (PCM s16le, 16 kHz, mono)
```

## Testes

**Backend (`unittest`):**

```bash
cd backend
venv/bin/python -m unittest discover -s tests
```

**Frontend (`Vitest`):**

```bash
cd frontend
npm test -- --watch=false
```

## Solução de problemas

| Sintoma | Causa provável | O que fazer |
| --- | --- | --- |
| Card mostra **Sem sinal** | URL RTSP incorreta, DVR inacessível, timeout ou credenciais inválidas | Teste a URL no VLC (`Mídia > Abrir fluxo de rede`) a partir da máquina do backend. |
| Card mostra **Câmera inativa** | Câmera desativada ou removida (código WebSocket `1008`) | Reative a câmera em **Configurações**. |
| Botão de som não toca áudio | `ffmpeg` ausente do `PATH`, câmera sem faixa de áudio ou modo silencioso no iOS | Rode `ffmpeg -version` no terminal do backend e verifique o volume/chave de silencioso do aparelho. |
| Requisições com erro `403` | Frontend acessado a partir de uma origem não permitida | Use a porta `4200` em rede privada ou adicione a origem em `CCTV_ALLOWED_ORIGINS`. |
| Não abre de outro dispositivo | Backend/frontend escutando apenas em `127.0.0.1` ou bloqueio de firewall | Siga [Acesso por outros dispositivos da rede](#acesso-por-outros-dispositivos-da-rede) e libere as portas `4200` e `8000` na rede privada. |
