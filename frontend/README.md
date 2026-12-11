# Angular CCTV - Frontend

Dashboard de monitoramento CCTV em tempo real desenvolvido com **Angular 21**, **Signals**, **RxJS** e **HTML5 Canvas**, consumindo streams de vídeo JPEG via WebSocket a partir do backend FastAPI.

## 🚀 Tecnologias e Arquitetura

- **Angular 21.2** — Componentes Standalone, controle de fluxo nativo (`@if`, `@for`) e `ChangeDetectionStrategy.OnPush` em toda a árvore de componentes.
- **Angular Signals** — Gerenciamento de estado reativo (`signal`, `computed`, `effect`, `input`, `output`, `viewChild`).
- **HTML5 Canvas + `createImageBitmap`** — Decodificação assíncrona de blobs JPEG e renderização 2D acelerada (`{ alpha: false }`), preenchendo 100% do canvas de **`1280x720` (16:9)** do card (a partir dos frames **`1280x720`** enviados pelo backend).
- **RxJS** — Controle de ciclo de vida da conexão WebSocket, reconexão com backoff exponencial (`retry` + `timer`) e cancelamento automático via cleanup de efeito.
- **Vitest** — Testes unitários rápidos integrados ao builder do Angular CLI.

## 📁 Estrutura de Pastas

```text
frontend/src/app/
├── core/
│   ├── constants/
│   │   ├── camera.constants.ts        # Definição das câmeras e dimensões padrão do canvas
│   │   └── websocket.constants.ts     # Porta, rota, tempos de backoff, tentativas e keepalive
│   ├── models/
│   │   ├── camera.model.ts            # Contratos CameraDefinition e CameraViewModel
│   │   ├── camera-status.model.ts     # Status 'online' | 'offline'
│   │   └── layout-mode.model.ts       # Modos 'grid-2x2' | 'focus-1x1'
│   └── services/
│       ├── camera-state.service.ts    # Estado global das câmeras e contadores online/total
│       ├── camera-stream.service.ts   # Cliente WebSocket binário (Blob) com keepalive ('ping')
│       ├── clock.service.ts           # Relógio operacional reativo atualizado a cada segundo
│       └── layout.service.ts          # Estado do modo de visualização (Grade vs Foco)
└── features/
    └── monitoring/
        ├── monitoring.page.*          # Shell principal da página de monitoramento
        └── components/
            ├── command-header/        # Cabeçalho com contador de câmeras online e relógio
            ├── monitoring-toolbar/    # Barra de ferramentas para alternar entre Grade e Foco
            ├── camera-grid/           # Matriz responsiva CSS Grid (2x2 e 1x1 sem recriar DOM)
            └── camera-card/           # Card individual de câmera com Canvas e painel de status
```

## ✨ Funcionalidades Principais

- **Transição Grade (2x2) ↔ Foco (1x1) sem reconexão:** O [`CameraGridComponent`](src/app/features/monitoring/components/camera-grid/camera-grid.component.ts) mantém uma única lista de `<app-camera-card />` no DOM e alterna a disposição visual via CSS Grid (`grid-auto-flow: dense`), evitando fechar e reabrir WebSockets ao trocar de layout ou selecionar outra câmera em destaque.
- **Feedback de Conexão em Tempo Real:** Cada [`CameraCardComponent`](src/app/features/monitoring/components/camera-card/camera-card.component.ts) informa visualmente o estado atual da conexão (`Ao vivo`, `Conectando...`, `Reconectando X/4`, `Sem sinal`, `Sem vídeo` ou `Câmera inativa`).
- **Reconexão Inteligente com Backoff Exponencial:** Em caso de queda de rede ou falha de captura no backend, o card tenta reconectar automaticamente respeitando o limite configurado, mas interrompe imediatamente as tentativas caso o backend informe que a câmera não existe ou está desativada (código WebSocket `1008`).
- **Acessibilidade (WCAG / ARIA):** Navegação completa por teclado (`Tab`, `Enter`, `Space`) nos cards de câmera e barra de ferramentas, atributos `aria-pressed` para estado de foco/seleção e região `aria-live="polite"` para anúncio de alterações no total de câmeras online.

## ⚙️ Configuração

### 1. Câmeras e Tamanho de Tela do Card (`src/app/core/constants/camera.constants.ts`)

As dimensões do `<canvas>` no frontend são definidas em **`1280x720` (16:9)** para preencher completamente o card da câmera com o frame capturado pelo backend (**`1280x720`**):

```ts
export const CAMERA_CANVAS_WIDTH: number = 1280;
export const CAMERA_CANVAS_HEIGHT: number = 720;
```

A lista de câmeras não fica no código: é cadastrada pelo botão **Configurações** da toolbar (componente `camera-settings`) e salva no SQLite do backend pela API `/api/cameras`, através do `CameraConfigService`. Cada câmera tem:

- `url`: URL RTSP com a senha mascarada (`****`). A URL completa fica só no backend; os WebSockets usam o `id`.
- `urlRevision`: muda quando a URL é trocada, fazendo o card reconectar.
- `label`: nome exibido no card (editável no card ou nas configurações).
- `streamEnabled`: quando `false`, o card é exibido como **Câmera inativa** e não abre conexão WebSocket.

### 2. Parâmetros de WebSocket (`src/app/core/constants/websocket.constants.ts`)

- `WEBSOCKET_BACKEND_PORT`: Porta do servidor FastAPI (padrão: `8000`).
- `WEBSOCKET_CAMERA_PATH`: Caminho base do endpoint WebSocket (padrão: `'/ws/camera'`).
- `WEBSOCKET_RECONNECT_DELAY_MS` / `WEBSOCKET_MAX_RECONNECT_DELAY_MS`: Intervalo inicial e máximo do backoff exponencial.
- `WEBSOCKET_MAX_RECONNECT_ATTEMPTS`: Número máximo de tentativas de reconexão automática.
- `WEBSOCKET_KEEPALIVE_INTERVAL_MS`: Intervalo de envio de `ping` para manter a conexão ativa.

## 🛠️ Scripts Disponíveis

Na pasta `frontend/`:

```bash
# Instalar dependências
npm install

# Iniciar servidor de desenvolvimento em http://localhost:4200
npm start

# Gerar build de produção em dist/frontend
npm run build

# Executar testes unitários com Vitest
npm test -- --watch=false
```
