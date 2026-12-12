"""Servicio HTTP de InmoData. Cloud Run controla quién puede entrar."""

import os
import threading
import time

from flask import Flask, Response, render_template, request

from Consultar_Datos.data import consultar_datos

app = Flask(__name__, static_folder="web", static_url_path="/web")
DURACION_CACHE = 300
bloqueo = threading.Lock()
pagina_cache = None
vence = 0.0


def obtener_panel():
    """Comparte un corte por instancia. La siguiente petición tras cinco minutos lo renueva."""
    global pagina_cache, vence
    with bloqueo:
        if pagina_cache is not None and time.monotonic() < vence:
            return pagina_cache

        df = consultar_datos()
        if df is None or df.empty:
            raise ValueError("La consulta no devolvió filas.")
        if not df.columns.is_unique:
            raise ValueError("Hay nombres de columnas repetidos.")
        # También admite el conector local que devuelve un DataFrame sin metadatos.
        dataset = os.getenv("DATASET") or os.getenv("BIGQUERY_DATASET")
        tabla = os.getenv("TABLE") or os.getenv("BIGQUERY_TABLE")
        nombre = f"BigQuery · {dataset}.{tabla}" if dataset and tabla else "BigQuery"
        # El navegador conserva los identificadores largos y las fechas como texto.
        fuente = {
            "nombre": nombre,
            "columnas": df.columns.tolist(),
            "filas": df.astype("string").fillna("").to_numpy().tolist(),
        }
        pagina_cache = render_template("index.html", fuente=fuente)
        vence = time.monotonic() + DURACION_CACHE
        app.logger.info("Panel actualizado con %d filas", len(df))
        return pagina_cache


@app.after_request
def proteger_respuesta(respuesta):
    # La asociación de .mjs en Windows puede cambiar el tipo que detecta Flask.
    # Se corrige en la respuesta final para los scripts servidos correctamente.
    if (request.endpoint == "static"
            and request.path.lower().endswith((".mjs", ".js"))
            and 200 <= respuesta.status_code < 300):
        respuesta.headers["Content-Type"] = "text/javascript; charset=utf-8"

    respuesta.headers["Cache-Control"] = "private, no-store"
    respuesta.headers["X-Content-Type-Options"] = "nosniff"
    respuesta.headers["Referrer-Policy"] = "no-referrer"
    respuesta.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    )
    return respuesta


@app.get("/")
def inicio():
    try:
        return obtener_panel()
    except Exception as error:
        # No exponer datos, nombres internos ni credenciales en las respuestas.
        app.logger.error("No se pudo generar el panel (%s)", type(error).__name__)
        return render_template("error.html"), 503, {"Retry-After": "30"}


@app.get("/salud")
def salud():
    """Comprueba el servidor sin consultar BigQuery."""
    return Response("OK", mimetype="text/plain")


if __name__ == "__main__":
    # En Cloud Run el Dockerfile inicia Gunicorn. Este modo es solo para el equipo local.
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "8080")), debug=False)
