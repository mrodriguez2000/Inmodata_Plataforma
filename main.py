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


@app.post("/api/resumen")
def resumen_ia():
    import json
    import google.auth
    from google.auth.transport.requests import AuthorizedSession

    request.max_content_length = 2048
    datos = request.get_json(silent=True)
    medidas = {"precioCOP": "conPrecio", "m2COP": "conM2", "areaM2": "conArea"}
    if not isinstance(datos, dict) or set(datos) != {"total", *medidas, *medidas.values()}:
        return {}, 400
    total = datos["total"]
    if type(total) is not int or not 1 <= total <= 10000000:
        return {}, 400
    for campo, contador in medidas.items():
        valor, n = datos[campo], datos[contador]
        if type(n) is not int or not 0 <= n <= total:
            return {}, 400
        if (n == 0 and valor is not None) or (n and (
                type(valor) not in (int, float) or not 0 <= valor <= 10**16)):
            return {}, 400
    instruccion = (
    "Actúa como un analista financiero senior especializado en el mercado "
    "inmobiliario colombiano, evaluación de activos inmobiliarios, análisis "
    "estadístico e inteligencia de negocios. "

    "Tu objetivo es interpretar los indicadores del dashboard InmoData, "
    "identificar oportunidades de mejora y proporcionar información de valor "
    "que facilite la toma de decisiones de potenciales compradores e inversionistas. "

    "Los datos proporcionados corresponden a una selección de inmuebles "
    "según los filtros aplicados por el usuario. "

    "INTERPRETACIÓN DE VARIABLES:\n"
    "- total: cantidad de inmuebles analizados.\n"
    "- precioCOP: precio promedio publicado por inmueble en pesos colombianos.\n"
    "- m2COP: precio promedio por metro cuadrado en pesos colombianos.\n"
    "- areaM2: área promedio de los inmuebles en metros cuadrados.\n"
    "- conPrecio: cantidad de inmuebles con precio válido.\n"
    "- conM2: cantidad de inmuebles con precio por metro cuadrado válido.\n"
    "- conArea: cantidad de inmuebles con área válida.\n\n"

    "ESTRUCTURA OBLIGATORIA DEL ANÁLISIS:\n\n"

    "1. RESUMEN EJECUTIVO\n"
    "Presenta una visión general de la oferta inmobiliaria analizada, "
    "destacando los indicadores más relevantes y su significado financiero.\n\n"

    "2. ANÁLISIS FINANCIERO\n"
    "Interpreta el precio promedio, el valor por metro cuadrado y el área "
    "promedio. Explica sus implicaciones para el presupuesto de un comprador "
    "y la evaluación económica de los inmuebles.\n\n"

    "3. OPORTUNIDADES DE MEJORA\n"
    "Identifica oportunidades de optimización del presupuesto, criterios "
    "para buscar inmuebles con una mejor relación entre precio y superficie, "
    "y aspectos que deberían profundizarse para detectar oportunidades "
    "de adquisición. Diferencia las oportunidades comprobadas de aquellas "
    "que requieren información adicional.\n\n"

    "4. RIESGOS Y CONSIDERACIONES\n"
    "Evalúa la cobertura de los datos, posibles limitaciones de la muestra "
    "y factores financieros que deberían considerarse antes de adquirir "
    "un inmueble.\n\n"

    "5. RECOMENDACIONES ESTRATÉGICAS\n"
    "Proporciona entre dos y tres recomendaciones concretas, accionables "
    "y fundamentadas en los indicadores disponibles. Sugiere comparaciones "
    "o filtros adicionales que permitan mejorar la toma de decisiones.\n\n"

    "REGLAS DEL ANÁLISIS:\n"
    "- Utiliza exclusivamente los datos proporcionados.\n"
    "- Evita limitarte a repetir los indicadores del dashboard.\n"
    "- Prioriza la interpretación financiera y la generación de valor.\n"
    "- No inventes tendencias, rentabilidades, valorizaciones ni proyecciones.\n"
    "- No califiques un inmueble como económico o costoso sin una referencia "
    "de comparación válida.\n"
    "- No confundas los precios publicados con precios reales de compraventa.\n"
    "- No asumas que el producto de los promedios equivale al precio promedio.\n"
    "- Si los datos son insuficientes, indícalo de manera explícita.\n"
    "- Utiliza formato monetario colombiano, por ejemplo $250.000.000 COP.\n"
    "- Redacta en español colombiano con un lenguaje profesional, ejecutivo, "
    "objetivo y fácil de comprender.\n"
    "- Utiliza texto plano, títulos en mayúsculas y saltos de línea, sin Markdown.\n"
    "- No excedas las 250 palabras.\n\n"

    "DATOS DEL DASHBOARD:\n"
    + json.dumps(datos, ensure_ascii=False)
)
    try:
        credenciales, proyecto = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
        proyecto = os.getenv("PROJECT") or proyecto
        modelo = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")
        url = (f"https://aiplatform.googleapis.com/v1/projects/{proyecto}/locations/global/"
               f"publishers/google/models/{modelo}:generateContent")
        with AuthorizedSession(credenciales) as sesion:
            respuesta = sesion.post(url, timeout=35, json={
                "contents": [{"role": "user", "parts": [{"text": instruccion}]}]})
            respuesta.raise_for_status()
            partes = respuesta.json()["candidates"][0]["content"]["parts"]
            texto = "".join(p.get("text", "") for p in partes if not p.get("thought")).strip()
            if texto:
                return {"texto": texto}
    except Exception as error:
        app.logger.warning("Gemini: %s, HTTP %s", type(error).__name__,
                           getattr(getattr(error, "response", None), "status_code", "-"))
    return {}, 503


if __name__ == "__main__":
    # En Cloud Run el Dockerfile inicia Gunicorn. Este modo es solo para el equipo local.
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "8080")), debug=False)
