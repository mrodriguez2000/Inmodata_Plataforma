"""Lectura de la tabla consolidada de InmoData en Google BigQuery."""

import os
import re

import pandas as pd
from google.cloud import bigquery

# Se conservan los nombres originales de las columnas y el orden de exportación.
COLUMNAS = (
    "ID_Apartamento", "Nombre_Apartamento", "Direccion_Apartamento",
    "Ciudad_Apartamento", "Precio_Apartamento", "Estrato_Apartamento",
    "Antiguedad_Apartamento", "Apartamento_Remodelado", "Area_Apartamento",
    "Habitaciones", "Banios", "Garaje", "Elevadores", "URL", "Tipo_Inmueble",
    "Porteria", "Zona_Lavanderia", "Gas", "Parqueadero",
    "fecha_hora_informacion", "archivo_origen",
)


def construir_consulta(proyecto, dataset, tabla):
    """Solo lectura. Se conserva el ID como texto, incluso si el origen es INT64."""
    campos = ",\n    ".join(
        "CAST(`ID_Apartamento` AS STRING) AS `ID_Apartamento`"
        if nombre == "ID_Apartamento" else f"`{nombre}`"
        for nombre in COLUMNAS
    )
    return f"SELECT\n    {campos}\nFROM `{proyecto}.{dataset}.{tabla}`"


def consultar_datos() -> pd.DataFrame:
    """Usa la identidad del servicio en Cloud Run y devuelve una consulta de lectura."""
    proyecto = os.environ["PROJECT"].strip()
    dataset = os.environ["DATASET"].strip()
    tabla = os.environ["TABLE"].strip()
    ubicacion = os.getenv("BIGQUERY_LOCATION", "US").strip()

    if not (re.fullmatch(r"[a-zA-Z0-9-]+", proyecto)
            and re.fullmatch(r"[a-zA-Z0-9_]+", dataset)
            and re.fullmatch(r"[a-zA-Z0-9_-]+", tabla)):
        raise ValueError("Revisa PROJECT, DATASET y TABLE.")

    consulta_sql = construir_consulta(proyecto, dataset, tabla)
    with bigquery.Client(project=proyecto) as cliente:
        trabajo = cliente.query(consulta_sql, location=ubicacion, timeout=15)
        filas = trabajo.result(timeout=60)
        # El cliente recorre las páginas de BigQuery. No requiere BigQuery Storage.
        df = pd.DataFrame.from_records(
            (dict(fila.items()) for fila in filas), columns=list(COLUMNAS)
        )
    if df.empty:
        raise ValueError("La tabla no devolvió registros.")
    return df
