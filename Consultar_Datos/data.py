from google.cloud import bigquery

# LIBRERIAS PARA ACCEDER A UN ENTORNO VIRTUAL
from dotenv import load_dotenv
from pathlib import Path
import os


def consultar_datos():
    # CARGAR LAS VARIABLES DE ENTORNO DESDE EL ARCHIVO .ENV COMO EL ESQUEMA DE CONEXION A BIGQUERY
    load_dotenv()
    PROJECT_NAME = os.getenv("PROJECT")
    DATASET_NAME = os.getenv("DATASET")
    TABLE_NAME = os.getenv("TABLE")

    # SE CREA UNA VARIABLE PARA TENER EL NOMBRE COMPLETO DE LA TABLA
    tabla_data = "{}.{}.{}".format(PROJECT_NAME, DATASET_NAME, TABLE_NAME)

    # SE CREA EL CLIENTE DE BIGQUERY
    cliente = bigquery.Client()

    # SE CREA LA CONSULTA SQL PARA OBTENER LOS DATOS DE LA TABLA
    consulta_sql = f"SELECT * FROM `{tabla_data}`"
    query_job = cliente.query(consulta_sql)
    return query_job.to_dataframe()