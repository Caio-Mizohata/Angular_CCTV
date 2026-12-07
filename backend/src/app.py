from contextlib import asynccontextmanager

import logging

import uvicorn
from fastapi import FastAPI

from database import DATABASE_PATH, init_database
from middlewares.cors import configure_cors
from routes.camera_api import router as camera_api_router
from routes.camera_routes import router as camera_router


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
    uvicorn.run(app, host='127.0.0.1', port=8000)
