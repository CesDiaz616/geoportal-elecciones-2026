# Geoportal de resultados electorales 2026

Tablero interactivo de las elecciones seccionales y CPCCS de Ecuador (29 de
noviembre de 2026), con datos preliminares del CNE. Muestra alcaldes por cantón,
prefectos por provincia y el desempeño de las organizaciones políticas.

## Qué incluye

- Mapa coroplético de ganadores por organización, con vistas alternas de margen
  de victoria y participación.
- Tablero con participación, actas pendientes, número de organizaciones y
  territorios; ranking de los más votados y de victorias por organización.
- Tabla de territorios con búsqueda y orden, y ficha de detalle con todos los
  candidatos y los totales del territorio.
- Pestaña **Más votados** con el alcalde o prefecto que obtuvo más votos y
  el ranking completo por votos absolutos.
- Pestaña **Impugnaciones** para prefectos y alcaldes: formulario con folio,
  estado y respuesta. El detalle, el nombre y el contacto no se publican.
- Al tocar una provincia o un cantón en el mapa se abre el mismo formulario
  como ventana emergente, con el territorio ya seleccionado.
- API propia sobre PostgreSQL + PostGIS; el navegador nunca recibe credenciales.

## Estructura

```
Elecciones/
├── capas/                 Datos originales (gpkg y csv). No van a Git.
├── db/
│   ├── migrations/        SQL numerado: 001 a 006 (esquema, impugnaciones, Telegram)
│   └── aplicar.py         Aplica migraciones pendientes
├── scripts/
│   ├── cargar_datos.py    Carga el GeoPackage en PostGIS
│   ├── telegram_configurar.py  Configura el webhook y muestra el enlace
│   └── requirements.txt
├── web/                   Sitio Next.js + Leaflet
└── (documentación local no versionada)
```

## Requisitos

Node.js LTS, Python 3.13, Git. La base es Supabase (PostgreSQL 17 + PostGIS).

## Puesta en marcha

```bash
# 1. Dependencias de Python
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r scripts/requirements.txt

# 2. Variables locales (no van a Git)
#    Crear .env.supabase con DATABASE_URL_SESION (puerto 5432)
#    Crear web/.env.local con DATABASE_URL (puerto 6543)

# 3. Esquema y datos
.venv\Scripts\python db\aplicar.py
.venv\Scripts\python scripts\cargar_datos.py --recargar

# 4. Sitio
cd web
npm install
npm run dev        # http://localhost:3100
```

`npm run build` debe terminar sin errores antes de publicar.

## Carga de datos

El cargador lee `capas/elecciones_2026.gpkg` y escribe en el esquema
`elecciones`. No modifica el original y es repetible:

- Sin argumentos: solo llena tablas vacías (no pisa lo editado en QGIS).
- `--recargar`: vacía las tablas de elecciones y vuelve a cargar.

## API

| Ruta | Devuelve |
|---|---|
| `GET /api/mapa?dignidad=18` | GeoJSON de cantones (17 = provincias) |
| `GET /api/resumen?dignidad=18` | Totales, participación y actas |
| `GET /api/top?dignidad=18&orden=votos&limite=500` | Territorios ordenados |
| `GET /api/organizaciones?dignidad=18` | Votos, victorias y peso por organización |
| `GET /api/territorio/CAN-260?dignidad=18` | Ficha y candidatos |
| `GET /api/impugnaciones?dignidad=18` | Registros y totales por estado |
| `POST /api/impugnaciones` | Registra una impugnación u observación |
| `GET /api/estado` | Huella para verificar la base |

Dignidades: 17 prefecto, 18 alcalde, 22 junta parroquial rural.

## Impugnaciones

Solo se aceptan **prefectos (17)** y **alcaldes (18)**. La pestaña
**Impugnaciones** permite registrar una observación, obtener un folio y ver el
estado y la respuesta publicada. El mismo formulario se abre como ventana
emergente al tocar una provincia o un cantón en el mapa, con el territorio
elegido ya cargado. No hay clave de edición: basta el nombre del responsable.

- Tabla: `elecciones.impugnaciones` (migración `003_impugnaciones.sql`).
- Estados: `recibida`, `en_revision`, `aceptada`, `rechazada`.
- La API pública devuelve folio, territorio, candidato, tipo, estado,
  respuesta y fechas. **No devuelve** el detalle, el nombre, el contacto ni el
  hash de IP.
- Límite antiabuso: 3 envíos cada 10 minutos y 10 por día desde una misma
  conexión (hash de IP con `IMPUGNACIONES_SALT`).
- El formulario es informativo y no sustituye una impugnación formal ante el
  CNE.

Para revisar un caso, actualiza el estado y la respuesta en Supabase:

```sql
update elecciones.impugnaciones
   set estado = 'en_revision',
       respuesta = 'En revisión por el equipo de validación.'
 where folio = 'IMP-2026-00001';
```

Al cambiar `estado` o `respuesta`, el trigger actualiza `actualizado_en` y la
base envía un aviso de Telegram a los suscritos (ver la sección siguiente).

## Avisos por Telegram

Hay dos avisos:

- **Alta**: cuando se registra una impugnación. Incluye folio, dignidad,
  territorio, candidato, tipo y fecha.
- **Validación**: cuando alguien cambia el estado o la respuesta en Supabase.
  Incluye el estado y la respuesta pública.

Ningún aviso incluye el detalle, el nombre, el contacto ni el hash de IP.

1. Crea el bot con **@BotFather** (`/newbot`). Guarda el token únicamente en
   `web/.env.local`; nunca lo pegues en un chat, un correo o un commit. Si se
   expone, usa `/revoke` en BotFather y genera otro.
2. Agrega el token a `web/.env.local`:

   ```text
   TELEGRAM_BOT_TOKEN=<token del bot>
   SITIO_URL=https://geoportal-elecciones-2026-nu.vercel.app
   ```

3. Genera los secretos, el código de invitación y el enlace:

   ```powershell
   .\.venv\Scripts\python scripts\telegram_configurar.py --generar
   ```

   El script completa `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_AVISOS_SECRET` y
   `TELEGRAM_START_CODE` en `web/.env.local` sin imprimirlos, y muestra el
   enlace `https://t.me/<usuario>?start=<código>`.
4. Copia `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`,
   `TELEGRAM_AVISOS_SECRET` y `TELEGRAM_START_CODE` en las variables de Vercel
   (Production y Preview) y vuelve a desplegar.
5. Configura el webhook y la base:

   ```powershell
   .\.venv\Scripts\python scripts\telegram_configurar.py
   ```

   El script llama a `setWebhook`, comprueba `getWebhookInfo`, guarda
   `TELEGRAM_AVISOS_SECRET` en Supabase Vault y el sitio en
   `elecciones.telegram_config`, y vuelve a mostrar el enlace.
6. Comparte ese enlace con el equipo. Al pulsarlo y pulsar **Iniciar**, el bot
   guarda el `chat_id` en `elecciones.telegram_suscripciones`; desde ese momento
   recibe los dos avisos.
7. Comandos del bot: `/prefectos` (o `/resultados`) muestra las 23 provincias
   con resultados de prefecto en botones; al elegir una se ven el ganador,
   todas las candidaturas, la participación y los totales, con botones para
   actualizar o volver a la lista. También se puede escribir
   `/prefectos pichincha` para ir directo a esa provincia. `/estado` y `/stop`
   administran los avisos; para reactivarlos se abre otra vez el enlace.

La tabla tiene RLS activo y sin permisos para `anon` ni `authenticated`; solo
la API con `DATABASE_URL` la lee. El webhook exige la cabecera secreta que
Telegram envía (`X-Telegram-Bot-Api-Secret-Token`).

El aviso de validación no lo envía el navegador: un trigger `AFTER UPDATE` de
`elecciones.impugnaciones` llama con `pg_net` a `/api/telegram/validacion`, y
esa ruta envía el mensaje con el token que vive solo en Vercel. La base guarda
únicamente el secreto interno en Vault (`telegram_avisos_secreto`). Como es la
base de Supabase la que llama al sitio, en local ese aviso solo funciona si la
base puede alcanzar la URL configurada; contra producción funciona sin
problemas.

## Seguridad

- Las claves viven solo en `.env.supabase` (raíz) y `web/.env.local`, ignorados
  por Git; el secreto interno de avisos se guarda cifrado en Supabase Vault. No
  hay variables `NEXT_PUBLIC_`.
- El único módulo que conoce la base es `web/src/lib/db.ts`, con
  `import "server-only"`.
- Los datos originales (`capas/`, `.gpkg`, `.csv`) tampoco se publican.

## Publicación

- Sitio en producción:
  `https://geoportal-elecciones-2026-nu.vercel.app`.
- Repositorio público:
  `https://github.com/CesDiaz616/geoportal-elecciones-2026`.
- Proyecto de Vercel con **raíz `web/`**: cada push a `main` publica de nuevo.
- `DATABASE_URL` vive como variable del servidor en Vercel (pooler 6543); no
  hay claves en el navegador.
- `/api/estado` sirve como ruta de salud. Un flujo diario de GitHub Actions
  (`.github/workflows/mantener-base.yml`) evita que Supabase pause la base por
  inactividad, y `web/vercel.json` deja un cron de respaldo.

Para publicar a mano, sin esperar al push:

```bash
cd web
npx vercel@latest deploy --prod --yes
```

