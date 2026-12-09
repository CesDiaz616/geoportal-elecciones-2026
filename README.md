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

## Documentación

- `PROCESO.md`: bitácora completa del montaje (datos, base, API, frontend,
  pruebas y pendientes).
- `ARQUITECTURA.md`: decisiones técnicas y estado del proyecto.
- `FICHA_PROYECTO.md`: datos operativos locales (no se versiona).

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
├── PROCESO.md             Bitácora del montaje
└── ARQUITECTURA.md        Decisiones y estado del proyecto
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

Repositorio en GitHub (privado):
`https://github.com/CesDiaz616/geoportal-elecciones-2026`.

El despliegue web sigue pendiente. Ver la guía A (secciones 8 a 10) para
Vercel. Antes de publicar: aplicar migraciones, cargar datos, definir
`DATABASE_URL` en Vercel y verificar `npm run build`.
