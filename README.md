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
- API propia sobre PostgreSQL + PostGIS; el navegador nunca recibe credenciales.

## Estructura

```
Elecciones/
├── capas/                 Datos originales (gpkg y csv). No van a Git.
├── db/
│   ├── migrations/        SQL numerado: 001_esquema, 002_funciones
│   └── aplicar.py         Aplica migraciones pendientes
├── scripts/
│   ├── cargar_datos.py    Carga el GeoPackage en PostGIS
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
| `GET /api/estado` | Huella para verificar la base |

Dignidades: 17 prefecto, 18 alcalde, 22 junta parroquial rural.

## Seguridad

- Las claves viven solo en `.env.supabase` (raíz) y `web/.env.local`, ignorados
  por Git. No hay variables `NEXT_PUBLIC_`.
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

