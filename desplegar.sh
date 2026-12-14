#!/usr/bin/env bash
# Ejecutar en Google Cloud Shell desde la carpeta del proyecto.
set -euo pipefail
cd "$(dirname "$0")"

PROYECTO="inmodata-513923"
DATASET="inmodata"
TABLA="apartamentos_consolidados"
UBICACION_BQ="US"
REGION="us-central1"
SERVICIO="inmodata-web"
APP_ID="inmodata-web-lector"
BUILD_ID="inmodata-web-build"
APP_SA="$APP_ID@$PROYECTO.iam.gserviceaccount.com"
BUILD_SA="$BUILD_ID@$PROYECTO.iam.gserviceaccount.com"

for herramienta in gcloud bq python3; do
  command -v "$herramienta" > /dev/null || { echo "Falta $herramienta. Usa Google Cloud Shell."; exit 1; }
done
echo "Proyecto $PROYECTO · Cloud Run $SERVICIO en $REGION · BigQuery $DATASET.$TABLA en $UBICACION_BQ"
echo "Se habilitarán APIs, dos cuentas de servicio y permisos de lectura y compilación."
echo "La compilación, el almacenamiento, las consultas y el servicio pueden generar cargos."

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  aiplatform.googleapis.com bigquery.googleapis.com iam.googleapis.com iap.googleapis.com --project="$PROYECTO"

# Detecta tabla o esquema incorrecto antes de construir la imagen.
bq --project_id="$PROYECTO" --format=prettyjson show --schema "$PROYECTO:$DATASET.$TABLA" | python3 -c '
import ast, json, pathlib, sys
columnas = {campo["name"] for campo in json.load(sys.stdin)}
codigo = ast.parse(pathlib.Path("Consultar_Datos/data.py").read_text(encoding="utf-8"))
esperadas = next(ast.literal_eval(n.value) for n in codigo.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "COLUMNAS")
faltan = sorted(set(esperadas) - columnas)
if faltan:
    sys.exit("Faltan columnas en la tabla. Revisa Consultar_Datos/data.py. " + ", ".join(faltan))
print("Esquema comprobado.")
'

# Evita sustituir un servicio que tenga el mismo nombre y otro propósito.
existente="$(gcloud run services list --region="$REGION" --project="$PROYECTO" \
  --filter="metadata.name=$SERVICIO" --format='value(metadata.name)')"
if [[ -n "$existente" ]]; then
  etiqueta="$(gcloud run services describe "$SERVICIO" --region="$REGION" --project="$PROYECTO" \
    --format='value(metadata.labels.inmodata)')"
  if [[ "$etiqueta" != "panel" ]]; then
    echo "Ya existe otro servicio llamado $SERVICIO. Cambia SERVICIO en el script."
    exit 1
  fi
fi

crear_cuenta() {
  local id="$1" nombre="$2" correo="$1@$PROYECTO.iam.gserviceaccount.com" actual
  if actual="$(gcloud iam service-accounts describe "$correo" --project="$PROYECTO" --format='value(displayName)' 2>/dev/null)"; then
    if [[ "$actual" != "$nombre" ]]; then
      echo "La cuenta $correo ya tiene otro propósito. Elige otro ID en el script."
      exit 1
    fi
  else
    gcloud iam service-accounts create "$id" --project="$PROYECTO" --display-name="$nombre"
  fi
}

crear_cuenta "$APP_ID" "InmoData Web Lectura"
crear_cuenta "$BUILD_ID" "InmoData Web Compilacion"

# Los permisos de una cuenta recién creada pueden tardar en propagarse.
con_reintento() {
  local espera
  for espera in 5 10 20; do
    if "$@"; then return 0; fi
    sleep "$espera"
  done
  "$@"
}

con_reintento gcloud projects add-iam-policy-binding "$PROYECTO" \
  --member="serviceAccount:$BUILD_SA" --role=roles/run.builder --condition=None --quiet --format=none
con_reintento gcloud projects add-iam-policy-binding "$PROYECTO" \
  --member="serviceAccount:$APP_SA" --role=roles/bigquery.jobUser --condition=None --quiet --format=none
con_reintento gcloud projects add-iam-policy-binding "$PROYECTO" --member="serviceAccount:$APP_SA" --role=roles/aiplatform.user --condition=None --quiet --format=none
con_reintento bq --project_id="$PROYECTO" add-iam-policy-binding --table \
  --member="serviceAccount:$APP_SA" --role=roles/bigquery.dataViewer "$PROYECTO:$DATASET.$TABLA"

# Envía únicamente los archivos de ejecución del dashboard a Cloud Build.
contexto="$(mktemp -d)"
trap 'rm -rf -- "$contexto"' EXIT
mkdir -p "$contexto"/{Consultar_Datos,templates,web/fonts}
cp Dockerfile main.py requirements.txt .dockerignore .gcloudignore "$contexto/"
cp Consultar_Datos/{__init__,data}.py "$contexto/Consultar_Datos/"
cp templates/{index,error}.html "$contexto/templates/"
cp web/{app.mjs,data.mjs,graphics.mjs,mark.svg,styles.css} "$contexto/web/"
cp web/fonts/{Inter.woff2,OFL.txt} "$contexto/web/fonts/"

gcloud run deploy "$SERVICIO" --project="$PROYECTO" --region="$REGION" \
  --source="$contexto" --build-service-account="projects/$PROYECTO/serviceAccounts/$BUILD_SA" \
  --service-account="$APP_SA" --no-allow-unauthenticated --invoker-iam-check \
  --update-labels="inmodata=panel" --port=8080 --cpu=1 --memory=1Gi \
  --min-instances=0 --max-instances=1 --concurrency=4 --timeout=120s \
  --set-env-vars="PROJECT=$PROYECTO,DATASET=$DATASET,TABLE=$TABLA,BIGQUERY_LOCATION=$UBICACION_BQ"

URL="$(gcloud run services describe "$SERVICIO" --project="$PROYECTO" --region="$REGION" --format='value(status.url)')"
printf '\nDirección HTTPS del servicio privado\n%s\n' "$URL"
echo "Para iniciar sesión desde el navegador, configura IAP en Seguridad y añade tu correo."
echo "https://console.cloud.google.com/run/detail/$REGION/$SERVICIO/security?project=$PROYECTO"
