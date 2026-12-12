"""Gráficos de InmoData. Las funciones devuelven figuras de Plotly."""

import json
import os
import re
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go


ETIQUETAS = {
    "Ciudad_Apartamento": "Ciudad",
    "Area_Apartamento": "Área (m²)",
    "Precio_Apartamento": "Precio publicado (COP)",
    "Precio_por_m2": "Precio por m² (COP)",
    "Mediana_precio_por_m2": "Mediana del precio por m² (COP)",
    "Estrato_Apartamento": "Estrato",
    "Habitaciones": "Habitaciones",
    "Banios": "Baños",
    "Antiguedad_Apartamento": "Antigüedad (años)",
    "Apartamento_Remodelado": "Remodelado",
    "Direccion_Apartamento": "Dirección",
}


def grafico_scatter(df):
    return px.scatter(
        df,
        x="Area_Apartamento",
        y="Precio_Apartamento",
        title="Precio vs área de apartamento",
        size="Precio_Apartamento",
        color="Precio_Apartamento",
        color_continuous_scale="aggrnyl",
        hover_data=["Area_Apartamento", "Precio_Apartamento"],
        labels=ETIQUETAS,
        template="plotly_dark",
    )


def grafico_barras_ciudad(df):
    figura = px.bar(
        df,
        x="Ciudad_Apartamento",
        y="Cantidad de Apartamentos",
        title="Cantidad de apartamentos por ciudad",
        color="Cantidad de Apartamentos",
        color_continuous_scale="aggrnyl",
        labels=ETIQUETAS,
        template="plotly_dark",
        text_auto=".2s",
    )
    figura.update_traces(texttemplate="%{y:.2s}", textposition="outside")
    return figura


def grafico_heatmap(df):
    """Recibe la matriz de correlación ya calculada."""
    return px.imshow(
        df,
        title="Mapa de calor de la correlación entre variables",
        text_auto=True,
        color_continuous_scale="aggrnyl",
        template="plotly_dark",
    )


def grafico_barras_precios(df):
    return px.bar(
        df,
        x="Precio promedio de Apartamentos",
        y="Ciudad_Apartamento",
        orientation="h",
        title="Precio promedio de apartamentos por ciudad",
        color="Precio promedio de Apartamentos",
        color_continuous_scale="aggrnyl",
        labels=ETIQUETAS,
        template="plotly_dark",
    )


def seleccionar_ultima_captura(df):
    """Conserva una fila por ID conocido y todas las filas sin ID."""
    fechas = pd.to_datetime(
        df["fecha_hora_informacion"],
        errors="coerce",
        utc=True,
    )
    ordenados = df.assign(_fecha_captura=fechas).sort_values(
        "_fecha_captura",
        ascending=False,
        na_position="last",
        kind="stable",
    )
    ids = ordenados["ID_Apartamento"].astype("string").str.strip()
    duplicados = ids.notna() & ids.ne("") & ids.duplicated()
    return ordenados.loc[~duplicados].drop(columns="_fecha_captura")


def preparar_precio_por_m2(df):
    """Agrega el precio por m² y conserva precios y áreas válidos."""
    datos = df.copy()
    for columna in ("Precio_Apartamento", "Area_Apartamento"):
        datos[columna] = pd.to_numeric(datos[columna], errors="coerce")

    precio = datos["Precio_Apartamento"]
    area = datos["Area_Apartamento"]
    validos = (
        precio.gt(0)
        & precio.lt(float("inf"))
        & area.gt(0)
        & area.lt(float("inf"))
    )

    datos = datos.loc[validos].copy()
    datos["Precio_por_m2"] = datos["Precio_Apartamento"] / datos["Area_Apartamento"]
    return datos


def grafico_mediana_precio_m2_por_ciudad(df):
    datos = preparar_precio_por_m2(df)
    resumen = (
        datos.groupby("Ciudad_Apartamento", as_index=False)
        .agg(
            Mediana_precio_por_m2=("Precio_por_m2", "median"),
            Registros_validos=("Precio_por_m2", "size"),
        )
        .sort_values("Mediana_precio_por_m2")
    )

    return px.bar(
        resumen,
        x="Mediana_precio_por_m2",
        y="Ciudad_Apartamento",
        orientation="h",
        hover_data=["Registros_validos"],
        title="Mediana del precio por m² por ciudad",
        labels={
            **ETIQUETAS,
            "Registros_validos": "Registros con precio y área válidos",
        },
        template="plotly_dark",
    )


def _grafico_barras_mediana(datos, grupo, variable, titulo, etiqueta_mediana):
    resumen = (
        datos.groupby(grupo, as_index=False, observed=True)
        .agg(
            Mediana=(variable, "median"),
            Apartamentos_validos=(variable, "size"),
        )
        .sort_values(grupo)
    )

    figura = px.bar(
        resumen,
        x=grupo,
        y="Mediana",
        title=titulo,
        hover_data={"Mediana": ":,.2f", "Apartamentos_validos": True},
        labels={
            **ETIQUETAS,
            "Mediana": etiqueta_mediana,
            "Apartamentos_validos": "Apartamentos incluidos",
        },
        template="plotly_dark",
    )
    figura.update_xaxes(
        type="category",
        categoryorder="array",
        categoryarray=resumen[grupo].tolist(),
    )
    return figura


def grafico_precio_m2_por_estrato(df):
    datos = preparar_precio_por_m2(df).dropna(subset=["Estrato_Apartamento"])
    return _grafico_barras_mediana(
        datos,
        grupo="Estrato_Apartamento",
        variable="Precio_por_m2",
        titulo="Mediana del precio por m² por estrato",
        etiqueta_mediana=ETIQUETAS["Mediana_precio_por_m2"],
    )


def grafico_area_por_habitaciones(df):
    area = pd.to_numeric(df["Area_Apartamento"], errors="coerce")
    datos = (
        df.assign(Area_Apartamento=area)
        .loc[area.gt(0) & area.lt(float("inf"))]
        .dropna(subset=["Habitaciones"])
    )

    return _grafico_barras_mediana(
        datos,
        grupo="Habitaciones",
        variable="Area_Apartamento",
        titulo="Mediana del área por número de habitaciones",
        etiqueta_mediana="Mediana del área (m²)",
    )


def grafico_precio_m2_por_antiguedad(df):
    datos = preparar_precio_por_m2(df)

    # Admite valores como 8, "8 años" y "1 año". Omite rangos.
    antiguedad = datos["Antiguedad_Apartamento"].astype("string").str.extract(
        r"^\s*(\d+(?:[.,]\d+)?)\s*(?:años?)?\s*$",
        flags=re.IGNORECASE,
        expand=False,
    )
    datos["Antiguedad_Apartamento"] = pd.to_numeric(
        antiguedad.str.replace(",", ".", regex=False),
        errors="coerce",
    )

    return px.scatter(
        datos.dropna(subset=["Antiguedad_Apartamento"]),
        x="Antiguedad_Apartamento",
        y="Precio_por_m2",
        color="Ciudad_Apartamento",
        title="Precio por m² según la antigüedad",
        labels=ETIQUETAS,
        template="plotly_dark",
    )


def grafico_precio_m2_por_caracteristica(df, caracteristica="Parqueadero"):
    """Compara medianas del precio por m² según parqueadero o remodelación."""
    if caracteristica not in ("Parqueadero", "Apartamento_Remodelado"):
        raise ValueError("Usa Parqueadero o Apartamento_Remodelado.")

    datos = preparar_precio_por_m2(df).dropna(subset=[caracteristica])
    nombre = ETIQUETAS.get(caracteristica, caracteristica).lower()

    return _grafico_barras_mediana(
        datos,
        grupo=caracteristica,
        variable="Precio_por_m2",
        titulo=f"Mediana del precio por m² según {nombre}",
        etiqueta_mediana=ETIQUETAS["Mediana_precio_por_m2"],
    )


def geocodificar_apartamentos(df, clave_api=None):
    """Envía cada dirección y ciudad única a Geoapify y agrega coordenadas."""
    clave_api = clave_api or os.getenv("GEOAPIFY_API_KEY")
    if not clave_api:
        raise ValueError("Configura GEOAPIFY_API_KEY o pasa clave_api.")

    columnas = ["Direccion_Apartamento", "Ciudad_Apartamento"]
    datos = df.copy()
    direcciones = datos[columnas].astype("string").apply(
        lambda columna: columna.str.strip()
    )
    completas = direcciones.dropna()
    completas = completas.loc[completas.ne("").all(axis=1)]

    coordenadas = {}
    for direccion, ciudad in completas.drop_duplicates().itertuples(
        index=False, name=None
    ):
        parametros = urlencode({
            "text": f"{direccion}, {ciudad}, Colombia",
            "filter": "countrycode:co",
            "format": "json",
            "limit": 1,
            "apiKey": clave_api,
        })
        url = f"https://api.geoapify.com/v1/geocode/search?{parametros}"

        try:
            with urlopen(url, timeout=15) as respuesta:
                resultados = json.load(respuesta)["results"]
        except HTTPError as error:
            raise RuntimeError(f"Geoapify devolvió HTTP {error.code}.") from None
        except (URLError, TimeoutError, ValueError, KeyError):
            raise RuntimeError(
                "No se pudo obtener una respuesta válida de Geoapify."
            ) from None

        if resultados:
            resultado = resultados[0]
            # Conserva coincidencias que identifican un edificio.
            if resultado.get("result_type") == "building":
                coordenadas[(direccion, ciudad)] = (
                    resultado["lat"],
                    resultado["lon"],
                )

    puntos = [
        coordenadas.get(par, (None, None))
        for par in direcciones.itertuples(index=False, name=None)
    ]
    datos["Latitud"] = [punto[0] for punto in puntos]
    datos["Longitud"] = [punto[1] for punto in puntos]
    return datos


def grafico_mapa_apartamentos(df):
    """Recibe coordenadas calculadas previamente y dibuja los puntos disponibles."""
    datos = df.copy()
    for columna in ("Latitud", "Longitud"):
        datos[columna] = pd.to_numeric(datos[columna], errors="coerce")

    datos = datos.loc[
        datos["Latitud"].between(-90, 90)
        & datos["Longitud"].between(-180, 180)
    ]

    if datos.empty:
        figura = go.Figure()
        figura.update_layout(
            title="Ubicación de apartamentos",
            template="plotly_dark",
        )
        figura.add_annotation(
            x=0.5,
            y=0.5,
            xref="paper",
            yref="paper",
            text="Sin direcciones geocodificadas",
            showarrow=False,
        )
        figura.update_xaxes(visible=False)
        figura.update_yaxes(visible=False)
        return figura

    return px.scatter_map(
        datos,
        lat="Latitud",
        lon="Longitud",
        color="Ciudad_Apartamento",
        hover_name="Direccion_Apartamento",
        hover_data=["Precio_Apartamento", "Area_Apartamento"],
        title="Ubicación de apartamentos",
        labels=ETIQUETAS,
        map_style="carto-darkmatter",
        template="plotly_dark",
    )