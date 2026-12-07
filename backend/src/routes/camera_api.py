from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status

from database import CameraRepository
from schemas.camera_schemas import CameraCreate, CameraOut, CameraUpdate

router = APIRouter(prefix="/api/cameras", tags=["cameras"])

_repository = CameraRepository()


def get_repository() -> CameraRepository:
    """Substituída nos testes."""
    return _repository


Repository = Annotated[CameraRepository, Depends(get_repository)]


# Rotas síncronas: rodam em threads e não travam os streams.
@router.get("", response_model=list[CameraOut])
def list_cameras(repository: Repository) -> list[CameraOut]:
    return [CameraOut.from_camera(camera) for camera in repository.list()]


@router.post("", response_model=CameraOut, status_code=status.HTTP_201_CREATED)
def create_camera(body: CameraCreate, repository: Repository) -> CameraOut:
    return CameraOut.from_camera(repository.create(body.url, body.label, body.streamEnabled))


@router.patch("/{camera_id}", response_model=CameraOut)
def update_camera(camera_id: str, body: CameraUpdate, repository: Repository) -> CameraOut:
    camera = repository.update(camera_id, label=body.label, url=body.url, stream_enabled=body.streamEnabled)
    if camera is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Câmera não encontrada")
    return CameraOut.from_camera(camera)


@router.delete("/{camera_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_camera(camera_id: str, repository: Repository) -> Response:
    if not repository.delete(camera_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Câmera não encontrada")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
