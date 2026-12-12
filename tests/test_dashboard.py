"""Pruebas del generador local con la biblioteca estándar de Python."""

import csv
import io
import json
import re
import tempfile
import unittest
from pathlib import Path

from main import construir_html, convertir_a_csv, consultar_datos


class GeneradorTest(unittest.TestCase):
    def test_corte_original(self):
        datos = convertir_a_csv(consultar_datos())
        registros = list(csv.DictReader(io.StringIO(datos["csv"]), delimiter="|"))
        self.assertEqual(len(registros), 1835)
        self.assertEqual(len(registros[0]), 21)
        self.assertEqual(sum(r["Tipo_Inmueble"] == "Apartamento" for r in registros), 1734)

    def test_html_sin_dependencias_externas(self):
        pagina = construir_html(consultar_datos())
        self.assertNotIn('src="app.mjs"', pagina)
        self.assertNotIn('href="styles.css"', pagina)
        self.assertNotIn("url(fonts/", pagina)
        self.assertNotIn("from './", pagina)
        self.assertEqual(pagina.count("data:text/javascript;charset=utf-8;base64,"), 2)
        self.assertIn("data:font/woff2;base64,", pagina)

    def test_csv_con_caracteres_especiales(self):
        csv_texto = 'ID_Apartamento|Nombre_Apartamento\n012|Edificio </script><script>prueba</script>'
        pagina = construir_html(csv_texto)
        bloque = re.search(r'id="fuente-inmodata">(.*?)</script>', pagina, re.S).group(1)
        self.assertEqual(json.loads(bloque)["csv"], csv_texto)
        self.assertNotIn("<script>prueba</script>", pagina)

    def test_codificacion_de_windows(self):
        with tempfile.TemporaryDirectory() as ruta:
            archivo = Path(ruta) / "prueba.csv"
            texto = "ID_Apartamento;Ciudad_Apartamento\n001;Bogotá"
            archivo.write_bytes(texto.encode("cp1252"))
            self.assertEqual(convertir_a_csv(archivo)["csv"], texto)

    def test_dataframe_si_hay_pandas(self):
        try:
            import pandas as pd
        except ImportError:
            self.skipTest("pandas solo se necesita si la consulta devuelve un DataFrame")
        df = pd.DataFrame([{
            "ID_Apartamento": "001", "Ciudad_Apartamento": "Bogotá",
            "Precio_Apartamento": 180000000, "Area_Apartamento": 45.0,
            "Estrato_Apartamento": 3, "Habitaciones": 2,
            "Nombre_Apartamento": "Torre A | Vista",
        }])
        salida = convertir_a_csv(df)
        registros = list(csv.DictReader(io.StringIO(salida["csv"]), delimiter="|"))
        self.assertEqual(list(registros[0]), list(df.columns))
        self.assertEqual(registros[0]["ID_Apartamento"], "001")
        self.assertEqual(registros[0]["Nombre_Apartamento"], "Torre A | Vista")
        self.assertIn("DataFrame de consultar_datos()", construir_html(df))

    def test_errores_de_entrada(self):
        with self.assertRaises(TypeError):
            convertir_a_csv(None)
        with self.assertRaises(ValueError):
            convertir_a_csv("solo_encabezado")


if __name__ == "__main__":
    unittest.main()
