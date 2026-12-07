"""Rodar em backend/: python -m unittest discover -s tests"""
import os
import sys
import tempfile
import unittest
import warnings
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
warnings.filterwarnings("ignore", category=DeprecationWarning)

from fastapi.testclient import TestClient  # noqa: E402
from starlette.websockets import WebSocketDisconnect  # noqa: E402

import app as app_module  # noqa: E402
from database import CameraRepository, init_database  # noqa: E402
from routes.camera_api import get_repository  # noqa: E402
from schemas.camera_schemas import mask_rtsp_url  # noqa: E402

URL = "rtsp://admin:s3nh@@192.168.0.10:554/cam/realmonitor?channel=1&subtype=0"


class CameraApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "data" / "test.db"
        init_database(self.db_path)
        self.repository = CameraRepository(self.db_path)
        app_module.app.dependency_overrides[get_repository] = lambda: self.repository
        self.client = TestClient(app_module.app)

    def tearDown(self):
        app_module.app.dependency_overrides.clear()
        self.tmp.cleanup()

    def test_cria_lista_e_mascara_a_senha(self):
        created = self.client.post("/api/cameras", json={"url": f"  {URL}  ", "label": " Portão "})
        self.assertEqual(created.status_code, 201)
        body = created.json()
        self.assertEqual(body["label"], "Portão")
        self.assertEqual(body["url"], "rtsp://admin:****@192.168.0.10:554/cam/realmonitor?channel=1&subtype=0")
        self.assertTrue(body["streamEnabled"])

        listed = self.client.get("/api/cameras").json()
        self.assertEqual([camera["id"] for camera in listed], [body["id"]])
        self.assertNotIn("s3nh", str(listed))
        # No banco fica a URL completa
        self.assertEqual(self.repository.get(body["id"]).url, URL)

    def test_nome_vazio_vira_camera_n_e_ordem_e_mantida(self):
        first = self.client.post("/api/cameras", json={"url": "rtsp://10.0.0.1/1"}).json()
        second = self.client.post("/api/cameras", json={"url": "rtsps://10.0.0.2/1", "label": "  "}).json()
        self.assertEqual(second["label"], "Câmera 2")
        self.assertEqual([c["id"] for c in self.client.get("/api/cameras").json()], [first["id"], second["id"]])

    def test_recusa_urls_e_campos_invalidos(self):
        for payload in (
            {"url": "http://10.0.0.1/1"},
            {"url": "rtsp://"},
            {"url": "rtsp://host:porta/1"},
            {"url": "rtsp://a b/1"},
            {"url": "rtsp://h/" + "x" * 3000},
            {"url": "rtsp://h/1", "extra": 1},
            {},
        ):
            self.assertEqual(self.client.post("/api/cameras", json=payload).status_code, 422, payload)
        self.assertEqual(self.client.get("/api/cameras").json(), [])

    def test_atualiza_campos_e_revisao_da_url(self):
        camera = self.client.post("/api/cameras", json={"url": "rtsp://10.0.0.1/1", "label": "A"}).json()
        path = f"/api/cameras/{camera['id']}"

        renamed = self.client.patch(path, json={"label": "Recepção", "streamEnabled": False}).json()
        self.assertEqual((renamed["label"], renamed["streamEnabled"], renamed["urlRevision"]), ("Recepção", False, 0))

        moved = self.client.patch(path, json={"url": "rtsp://10.0.0.9/2"}).json()
        self.assertEqual((moved["url"], moved["urlRevision"]), ("rtsp://10.0.0.9/2", 1))
        same = self.client.patch(path, json={"url": "rtsp://10.0.0.9/2"}).json()
        self.assertEqual(same["urlRevision"], 1)

        self.assertEqual(self.client.patch(path, json={"label": "  "}).status_code, 422)
        self.assertEqual(self.client.patch(path, json={"url": "ftp://x"}).status_code, 422)
        self.assertEqual(self.client.patch("/api/cameras/nao-existe", json={"label": "x"}).status_code, 404)

    def test_remove(self):
        camera = self.client.post("/api/cameras", json={"url": "rtsp://10.0.0.1/1"}).json()
        self.assertEqual(self.client.delete(f"/api/cameras/{camera['id']}").status_code, 204)
        self.assertEqual(self.client.delete(f"/api/cameras/{camera['id']}").status_code, 404)
        self.assertEqual(self.client.get("/api/cameras").json(), [])

    def test_websocket_recusa_camera_inexistente_ou_desativada(self):
        camera = self.client.post("/api/cameras", json={"url": "rtsp://10.0.0.1/1"}).json()
        self.client.patch(f"/api/cameras/{camera['id']}", json={"streamEnabled": False})

        for path in ("/ws/camera/nao-existe", f"/ws/camera/{camera['id']}", f"/ws/audio/{camera['id']}"):
            with self.client.websocket_connect(path) as ws:
                with self.assertRaises(WebSocketDisconnect) as closed:
                    ws.receive_bytes()
                self.assertEqual(closed.exception.code, 1008, path)

    @unittest.skipIf(os.name == "nt", "Permissões POSIX")
    def test_arquivo_do_banco_so_legivel_pelo_dono(self):
        self.assertEqual(self.db_path.stat().st_mode & 0o777, 0o600)


class OriginTest(unittest.TestCase):
    """CORS + OriginGuard."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        db_path = Path(self.tmp.name) / "test.db"
        init_database(db_path)
        self.repository = CameraRepository(db_path)
        app_module.app.dependency_overrides[get_repository] = lambda: self.repository
        self.client = TestClient(app_module.app)

    def tearDown(self):
        app_module.app.dependency_overrides.clear()
        self.tmp.cleanup()

    def test_aceita_frontend_local_e_da_rede_privada(self):
        for origin in ("http://localhost:4200", "http://127.0.0.1:4200", "http://192.168.0.5:4200",
                       "http://10.1.2.3:4200", "http://172.20.0.9:4200"):
            response = self.client.get("/api/cameras", headers={"Origin": origin})
            self.assertEqual(response.status_code, 200, origin)
            self.assertEqual(response.headers.get("access-control-allow-origin"), origin)

    def test_recusa_outras_origens(self):
        for origin in ("https://evil.example", "http://localhost:4201", "http://192.168.0.5:4200.evil.com",
                       "http://172.32.0.1:4200", "null"):
            response = self.client.get("/api/cameras", headers={"Origin": origin})
            self.assertEqual(response.status_code, 403, origin)
            self.assertNotIn("access-control-allow-origin", response.headers)

    def test_post_de_outro_site_nao_chega_na_rota(self):
        response = self.client.post(
            "/api/cameras", json={"url": "rtsp://10.0.0.1/1"}, headers={"Origin": "https://evil.example"}
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.repository.list(), [])

    def test_preflight_do_frontend_libera_patch(self):
        response = self.client.options(
            "/api/cameras/x",
            headers={
                "Origin": "http://localhost:4200",
                "Access-Control-Request-Method": "PATCH",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("PATCH", response.headers["access-control-allow-methods"])

    def test_websocket_de_outra_origem_e_recusado(self):
        camera = self.repository.create("rtsp://10.0.0.1/1")
        with self.assertRaises(WebSocketDisconnect):
            with self.client.websocket_connect(f"/ws/camera/{camera.id}", headers={"Origin": "https://evil.example"}):
                pass

    def test_sem_origin_continua_funcionando(self):
        self.assertEqual(self.client.get("/api/cameras").status_code, 200)


class MaskTest(unittest.TestCase):
    def test_mascara_somente_a_senha(self):
        self.assertEqual(mask_rtsp_url("rtsp://10.0.0.1:554/1"), "rtsp://10.0.0.1:554/1")
        self.assertEqual(mask_rtsp_url("rtsp://user@10.0.0.1/1"), "rtsp://user@10.0.0.1/1")
        self.assertEqual(mask_rtsp_url("rtsps://u:p%40ss@[::1]:322/x"), "rtsps://u:****@[::1]:322/x")


if __name__ == "__main__":
    unittest.main()
