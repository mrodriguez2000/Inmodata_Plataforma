El botón Resumen con IA usa Gemini en Vertex AI (global). El despliegue habilita aiplatform.googleapis.com y concede roles/aiplatform.user al lector en el proyecto. Cada consulta nueva puede generar cargos. Solo se envían promedios y conteos, incluso al importar CSV. Mantén el servicio privado.

# InmoData Web · Cloud Run y BigQuery

Esta versión abre el dashboard mediante una dirección HTTPS. El proceso que carga la tabla puede continuar en tu Cloud Run Job. El dashboard se ejecuta en un servicio independiente de Cloud Run. El código de esta carpeta sustituye el generador local de HTML solo para el despliegue web.

## 1. Comprueba la configuración

Abre [Google Cloud Shell](https://shell.cloud.google.com/?project=inmodata-513923) con la cuenta que administra el proyecto. El proyecto debe tener facturación activa. Para el primer despliegue necesitas permisos para habilitar APIs, crear cuentas de servicio, usarlas y asignarles los roles indicados, gestionar el acceso a la tabla, compilar desde código fuente y desplegar en Cloud Run. La configuración del acceso desde navegador requiere permisos para administrar IAP.

La versión incluye la corrección de tipo MIME para los módulos JavaScript y el conector de BigQuery para Cloud Run. Usa la carpeta completa del ZIP. No hay que copiar la carpeta de tu entorno virtual, las credenciales, el archivo .env ni el conector local. El archivo `desplegar.sh` usa estos valores. Si cambias alguno, edítalo antes de ejecutarlo.

| Parámetro | Valor |
| --- | --- |
| Proyecto | `inmodata-513923` |
| Dataset | `inmodata` |
| Tabla | `apartamentos_consolidados` |
| Ubicación de BigQuery | `US` |
| Región elegida para Cloud Run | `us-central1` |
| Servicio web | `inmodata-web` |

En Cloud Shell, abre el menú de tres puntos, selecciona **Subir** y carga el ZIP en tu carpeta personal. Ejecuta los comandos juntos en la terminal de Cloud Shell.

```bash
cd ~
unzip InmoData_CloudRun.zip
cd InmoData_CloudRun
bash desplegar.sh
```

Autoriza Cloud Shell si Google te lo pide. Si aparece una pregunta sobre la creación de un repositorio de Artifact Registry para las imágenes de Cloud Run, acepta para continuar. Al terminar, busca la dirección HTTPS que imprime el script. Antes de activar el acceso mediante IAP, abrir la dirección directamente en un navegador puede dar un error 403.

## 2. Habilita el acceso privado con tu cuenta de Google

1. Entra en [Cloud Run](https://console.cloud.google.com/run?project=inmodata-513923), selecciona **Servicios** y abre **inmodata-web**.
2. En **Seguridad**, selecciona **Requerir autenticación** y después **Identity-Aware Proxy (IAP)**. Al habilitarlo desde la consola, Google concede el permiso de invocación al agente de IAP.
3. En IAP selecciona **Editar política**. Añade tu correo, guarda la política y guarda los cambios de seguridad. El rol de acceso es **IAP-secured Web App User** (`roles/iap.httpsResourceAccessor`). Revisa si existen otros accesos heredados. Mantén el servicio privado.
4. Si el proyecto no pertenece a una organización o tu cuenta es externa, Google puede pedirte configurar OAuth una vez. En **Configurar en IAP**, sigue el asistente de consentimiento y elige audiencia **Externa** cuando corresponda. Si el cliente está en pruebas, añade tu cuenta como usuario de prueba. Si debes crearlo manualmente, sigue la [guía de IAP para Cloud Run](https://docs.cloud.google.com/run/docs/securing/identity-aware-proxy-cloud-run). Guarda las credenciales del cliente OAuth en IAP y mantenlas fuera del código.
5. Abre la URL del servicio con tu cuenta. En una ventana privada sin sesión comprueba que Google pide autenticación antes de mostrar las direcciones y los precios. Verifica que otra cuenta sin acceso no pueda abrirlos.

La ruta `/salud` devuelve `OK` si funciona el servidor. La página principal también comprueba que se pueda consultar BigQuery. Ambas están detrás de la autenticación de Cloud Run. No concedas acceso a `allUsers` ni a `allAuthenticatedUsers`.

## Recursos, datos y costos

- El script habilita las APIs necesarias y configura dos cuentas de servicio dedicadas. La de compilación recibe `roles/run.builder`. La del dashboard recibe `roles/bigquery.jobUser` en el proyecto y `roles/bigquery.dataViewer` solo en la tabla. Usa la identidad del servicio. No requiere una clave JSON ni un archivo .env.
- Cloud Build crea la imagen mediante Dockerfile y la almacena en Artifact Registry. Cloud Run usa una CPU, 1 GiB de memoria y de cero a una instancia por revisión. El servicio, la compilación, el almacenamiento y las consultas pueden generar cargos. El límite de instancias no es un tope de facturación.
- La primera visita a una instancia consulta las 21 columnas originales. Durante cinco minutos se comparte ese corte entre usuarios autorizados de la instancia. Después, la siguiente visita o recarga lo renueva. Si la instancia se reinicia, la siguiente visita consulta de nuevo. La pestaña abierta mantiene el corte hasta que se recarga.
- Quien entra puede ver y exportar las filas completas, incluidas direcciones. Todos los usuarios autorizados ven el mismo conjunto. Los filtros y la importación opcional del CSV se ejecutan en el navegador. No se escribe en BigQuery.
- Cuando cambien los datos, recarga tras cinco minutos. Para cambios de código, vuelve a ejecutar `bash desplegar.sh` desde la carpeta. Comprueba los permisos si tu proceso elimina y vuelve a crear la tabla.

## Diagnóstico

| Problema | Acción |
| --- | --- |
| Error al compilar justo después de crear las cuentas | Espera un par de minutos por la propagación de permisos y vuelve a ejecutar el script. Revisa Cloud Build y el rol de compilación. |
| Faltan columnas | Compara el esquema de la tabla con `COLUMNAS` en `Consultar_Datos/data.py`. |
| Error 403 en el navegador | Revisa IAP, el correo de la sesión, la política de acceso y el cliente OAuth si se requiere. |
| Error 503 en el panel | Prueba `/salud`. Si devuelve OK, revisa los registros de Cloud Run y comprueba la ubicación, la tabla, sus datos y los permisos del lector. |
| No encuentro el enlace | En Cloud Run, abre el servicio y copia su URL HTTPS. |

## Prueba local opcional

Con Python 3.12 y un entorno virtual, ejecuta `python -m pip install -r requirements.txt` y `python -m unittest discover -s tests -v`. Las pruebas simulan BigQuery. Para arrancar la web localmente con datos reales, configura las credenciales predeterminadas de Google y las variables de entorno `PROJECT`, `DATASET`, `TABLE` y `BIGQUERY_LOCATION`. Ejecuta `python main.py` y abre http://127.0.0.1:8080. El servidor local solo escucha en tu equipo y no usa IAP.

## Documentación oficial

- [Despliegue desde código fuente](https://docs.cloud.google.com/run/docs/deploying-source-code)
- [Cuenta de compilación de Cloud Run](https://docs.cloud.google.com/run/docs/configuring/services/build-service-account)
- [Roles para consultar BigQuery](https://docs.cloud.google.com/bigquery/docs/running-queries)
- [Configurar IAP en Cloud Run](https://docs.cloud.google.com/run/docs/securing/identity-aware-proxy-cloud-run)
- [Costos de Cloud Run](https://cloud.google.com/run/pricing) y [costos de BigQuery](https://cloud.google.com/bigquery/pricing)
