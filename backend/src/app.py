from contextlib import asynccontextmanager

import logging

import uvicorn
from fastapi import FastAPI

from config.logging_config import configure_logging
from database import DATABASE_PATH, init_database
from middlewares.cors import configure_cors
from routes.camera_api import router as camera_api_router
from routes.camera_routes import router as camera_router


# Aplicado na importação: vale também para `uvicorn app:app`, que configura os logs antes de carregar o app.
configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_database()  # Cria o banco e aplica migrações
    logger.info("Banco de dados: %s", DATABASE_PATH)
    yield


# Configuração do aplicativo FastAPI
app = FastAPI(lifespan=lifespan)
configure_cors(app)
app.include_router(camera_api_router)
app.include_router(camera_router)

if __name__ == '__main__':
    # log_config=None: mantém a configuração acima em vez da padrão do uvicorn.
    uvicorn.run(app, host='127.0.0.1', port=8000, log_config=None)
