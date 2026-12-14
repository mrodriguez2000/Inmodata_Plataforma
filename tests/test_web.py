"""Pruebas locales sin identidad de Google ni cargos en BigQuery."""
import os
import unittest
from unittest.mock import MagicMock, patch

import pandas as pd
from google.api_core.exceptions import Forbidden

import main
from Consultar_Datos import data


class PruebasPanel(unittest.TestCase):
    def test_modulos_javascript(self):
        with patch("mimetypes.guess_type", return_value=("application/octet-stream", None)):
            for modulo in ["app", "graphics", "data"]:
                with self.client.get(f"/web/{modulo}.mjs") as respuesta:
                    self.assertEqual(respuesta.status_code, 200)
                    self.assertEqual(respuesta.mimetype, "text/javascript")
                    self.assertEqual(respuesta.headers["X-Content-Type-Options"], "nosniff")
            self.assertEqual(self.client.get("/web/faltante.mjs").status_code, 404)

    def setUp(self):
        self.entorno = patch.dict(os.environ, PROJECT="proyecto-ejemplo",
                                  DATASET="inmodata", TABLE="apartamentos_consolidados",
                                  BIGQUERY_LOCATION="US")
        self.entorno.start()
        self.addCleanup(self.entorno.stop)
        main.pagina_cache = None
        main.vence = 0
        self.client = main.app.test_client()
        self.df = pd.DataFrame([{
            "ID_Apartamento": "9007199254740993", "Ciudad_Apartamento": "BOGOTÁ",
            "Precio_Apartamento": 250000000, "Area_Apartamento": 50,
            "Estrato_Apartamento": 3, "Habitaciones": 2,
            "Nombre_Apartamento": "</script><script>alert(1)</script>"
        }])

    @patch("main.consultar_datos")
    def test_carga_y_cache(self, consulta):
        consulta.return_value = self.df
        with patch("main.time.monotonic", return_value=1000):
            respuesta = self.client.get("/")
        self.assertEqual(respuesta.status_code, 200)
        self.assertIn("no-store", respuesta.headers["Cache-Control"])
        self.assertIn(b"9007199254740993", respuesta.data)
        self.assertNotIn(b"<script>alert(1)</script>", respuesta.data)
        with patch("main.time.monotonic", return_value=1299):
            self.assertEqual(self.client.get("/").data, respuesta.data)
        consulta.assert_called_once_with()
        with patch("main.time.monotonic", return_value=1300):
            self.assertEqual(self.client.get("/").status_code, 200)
        self.assertEqual(consulta.call_count, 2)

    @patch("main.consultar_datos")
    def test_error_y_recuperacion(self, consulta):
        consulta.side_effect = [Forbidden("detalle privado"), self.df]
        respuesta = self.client.get("/")
        self.assertEqual(respuesta.status_code, 503)
        self.assertNotIn(b"detalle privado", respuesta.data)
        self.assertEqual(self.client.get("/").status_code, 200)

    @patch("main.consultar_datos")
    def test_rutas(self, consulta):
        self.assertEqual(self.client.get("/salud").data, b"OK")
        for ruta in ["/main.py", "/.env", "/web/index.html", "/Consultar_Datos/data.py"]:
            self.assertEqual(self.client.get(ruta).status_code, 404)
        self.assertEqual(self.client.post("/").status_code, 405)
        consulta.assert_not_called()

    @patch("Consultar_Datos.data.bigquery.Client")
    def test_cliente_bigquery(self, cliente):
        job = MagicMock()
        job.result.return_value = iter(self.df.to_dict("records"))
        consulta = cliente.return_value.__enter__.return_value.query
        consulta.return_value = job
        df = data.consultar_datos()
        self.assertEqual(len(df), 1)
        self.assertEqual(list(df.columns), list(data.COLUMNAS))
        self.assertEqual(consulta.call_args.kwargs["location"], "US")
        self.assertIn("FROM `proyecto-ejemplo.inmodata.apartamentos_consolidados`",
                      consulta.call_args.args[0])
        self.assertEqual(df.iloc[0].ID_Apartamento, "9007199254740993")


if __name__ == "__main__":
    unittest.main()
