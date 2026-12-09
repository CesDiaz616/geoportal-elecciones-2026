"""Carga el GeoPackage de elecciones en PostgreSQL + PostGIS.

No modifica el original: solo lee de capas/ y escribe en la base.

Uso:
    .venv\\Scripts\\python scripts\\cargar_datos.py            # solo llena tablas vacias
    .venv\\Scripts\\python scripts\\cargar_datos.py --recargar # vacia y vuelve a cargar

Lee la cadena de conexion de .env.supabase (DATABASE_URL_SESION).
"""
from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

import psycopg

RAIZ = Path(__file__).resolve().parent.parent
GPKG_POR_DEFECTO = RAIZ / "capas" / "elecciones_2026.gpkg"

# Tamano de la envolvente (envelope) segun las banderas del encabezado GeoPackage.
ENVOLVENTES = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}


def leer_env():
    env = {}
    for linea in (RAIZ / ".env.supabase").read_text(encoding="utf-8").splitlines():
        if "=" in linea and not linea.strip().startswith("#"):
            k, v = linea.split("=", 1)
            env[k.strip()] = v.strip()
    return env


def wkb_desde_gpkg(blob: bytes) -> bytes:
    """Quita el encabezado GeoPackage y devuelve el WKB puro."""
    if not blob or blob[:2] != b"GP":
        raise ValueError("Geometria sin cabecera GeoPackage")
    flags = blob[3]
    indicador = (flags & 0x0E) >> 1
    if indicador not in ENVOLVENTES:
        raise ValueError(f"Envolvente desconocida: {indicador}")
    return blob[8 + ENVOLVENTES[indicador]:]


def capas_gpkg(ruta: Path):
    """Devuelve un dict nombre -> (filas, columnas) de las tablas del gpkg."""
    con = sqlite3.connect(ruta)
    con.row_factory = sqlite3.Row
    datos = {}
    for nombre in ("provincias", "cantones", "parroquias", "resultados", "territorios"):
        cur = con.execute(f'select * from "{nombre}"')
        columnas = [d[0] for d in cur.description]
        datos[nombre] = (cur.fetchall(), columnas)
    con.close()
    return datos


def insertar(con, tabla: str, columnas: list[str], filas: list[tuple]):
    if not filas:
        print(f"  {tabla}: sin filas")
        return
    marcadores = ", ".join(["%s"] * len(columnas))
    sql = f'insert into elecciones."{tabla}" ({", ".join(columnas)}) values ({marcadores})'
    with con.transaction():
        with con.cursor() as cur:
            cur.executemany(sql, filas, returning=False)
    print(f"  {tabla}: {len(filas)} filas")


def insertar_geometrias(con, tabla: str, filas: list[tuple]):
    """filas: (id, codpro, [codcan, [codpar,]] nombre..., tipo?, wkb)"""
    if not filas:
        return
    if tabla == "provincias":
        sql = """insert into elecciones.provincias (id, codpro, provincia, geom)
                 values (%s, %s, %s, ST_Multi(ST_CollectionExtract(
                   ST_MakeValid(ST_GeomFromWKB(%s, 4326)), 3)))"""
    elif tabla == "cantones":
        sql = """insert into elecciones.cantones (id, codpro, provincia, codcan, canton, geom)
                 values (%s, %s, %s, %s, %s, ST_Multi(ST_CollectionExtract(
                   ST_MakeValid(ST_GeomFromWKB(%s, 4326)), 3)))"""
    elif tabla == "parroquias":
        sql = """insert into elecciones.parroquias
                 (id, codpro, provincia, codcan, canton, codpar, parroquia, tipo, geom)
                 values (%s, %s, %s, %s, %s, %s, %s, %s, ST_Multi(ST_CollectionExtract(
                   ST_MakeValid(ST_GeomFromWKB(%s, 4326)), 3)))"""
    else:
        raise ValueError(tabla)
    with con.transaction():
        with con.cursor() as cur:
            cur.executemany(sql, filas)
    print(f"  {tabla}: {len(filas)} geometrias")


def filas_provincias(rows):
    return [(r["ID"], r["CODPRO"], r["PROVINCIA"], wkb_desde_gpkg(r["geom"])) for r in rows]


def filas_cantones(rows):
    return [(r["ID"], r["CODPRO"], r["PROVINCIA"], r["CODCAN"], r["CANTON"],
             wkb_desde_gpkg(r["geom"])) for r in rows]


def filas_parroquias(rows):
    return [(r["ID"], r["CODPRO"], r["PROVINCIA"], r["CODCAN"], r["CANTON"],
             r["CODPAR"], r["PARROQUIA"], r["TIPO"], wkb_desde_gpkg(r["geom"]))
            for r in rows]


def entero(valor):
    if valor is None or valor == "":
        return None
    return int(round(float(valor)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--recargar", action="store_true",
                    help="vacia las tablas de elecciones y vuelve a cargar")
    ap.add_argument("--gpkg", default=str(GPKG_POR_DEFECTO))
    ap.add_argument("--solo", default="",
                    help="lista separada por comas: provincias,cantones,parroquias,resultados,territorios")
    args = ap.parse_args()

    ruta = Path(args.gpkg)
    if not ruta.exists():
        sys.exit(f"No existe el GeoPackage: {ruta}")

    env = leer_env()
    url = env.get("DATABASE_URL_SESION")
    if not url:
        sys.exit("Falta DATABASE_URL_SESION en .env.supabase")

    print(f"Leyendo {ruta.name} ...")
    datos = capas_gpkg(ruta)
    for nombre, (filas, _) in datos.items():
        print(f"  {nombre}: {len(filas)} filas en el gpkg")

    tablas = ("provincias", "cantones", "parroquias", "resultados", "territorios")
    pedidas = [t.strip() for t in args.solo.split(",") if t.strip()] or list(tablas)
    desconocidas = set(pedidas) - set(tablas)
    if desconocidas:
        sys.exit(f"Tablas desconocidas: {desconocidas}")

    with psycopg.connect(url, connect_timeout=25, autocommit=False) as con:
        if args.recargar:
            con.execute("truncate table " + ", ".join(f"elecciones.{t}" for t in tablas))
            con.commit()
            print("Tablas vaciadas.")

        for tabla in tablas:
            if tabla not in pedidas:
                continue
            filas, _ = datos[tabla]
            if not filas:
                continue
            n = con.execute(f"select count(*) from elecciones.{tabla}").fetchone()[0]
            if n > 0 and not args.recargar:
                print(f"= {tabla}: ya tiene {n} filas (se omite; usa --recargar)")
                continue
            print(f"+ {tabla}")

            if tabla == "provincias":
                insertar_geometrias(con, tabla, filas_provincias(filas))
            elif tabla == "cantones":
                insertar_geometrias(con, tabla, filas_cantones(filas))
            elif tabla == "parroquias":
                insertar_geometrias(con, tabla, filas_parroquias(filas))
            elif tabla == "resultados":
                columnas = ["cod_dignidad", "dignidad", "nivel", "id", "territorio",
                            "puesto", "candidato", "organizacion", "listas", "votos",
                            "porcentaje"]
                valores = [(r["COD_DIGNIDAD"], r["DIGNIDAD"], r["NIVEL"], r["ID"],
                            r["TERRITORIO"], r["PUESTO"], r["CANDIDATO"],
                            r["ORGANIZACION"],
                            None if r["LISTAS"] is None else str(r["LISTAS"]),
                            int(r["VOTOS"] or 0), r["PORCENTAJE"]) for r in filas]
                insertar(con, tabla, columnas, valores)
            elif tabla == "territorios":
                columnas = ["cod_dignidad", "dignidad", "nivel", "id", "territorio",
                            "provincia", "canton", "candidato_1", "organizacion_1",
                            "votos_1", "porc_1", "candidato_2", "organizacion_2",
                            "votos_2", "porc_2", "n_opciones", "votos_validos",
                            "nulos", "blancos", "sufragantes", "electores",
                            "participacion", "actas_validas", "actas_novedad",
                            "actas_pendientes", "corte_cne"]
                valores = [(r["COD_DIGNIDAD"], r["DIGNIDAD"], r["NIVEL"], r["ID"],
                            r["TERRITORIO"], r["PROVINCIA"], r["CANTON"],
                            r["CANDIDATO_1"], r["ORGANIZACION_1"],
                            entero(r["VOTOS_1"]), r["PORC_1"],
                            r["CANDIDATO_2"], r["ORGANIZACION_2"],
                            entero(r["VOTOS_2"]), r["PORC_2"], r["N_OPCIONES"],
                            entero(r["VOTOS_VALIDOS"]), entero(r["NULOS"]),
                            entero(r["BLANCOS"]), entero(r["SUFRAGANTES"]),
                            entero(r["ELECTORES"]), r["PARTICIPACION"],
                            r["ACTAS_VALIDAS"], r["ACTAS_NOVEDAD"],
                            r["ACTAS_PENDIENTES"], r["CORTE_CNE"]) for r in filas]
                insertar(con, tabla, columnas, valores)

        con.commit()
        con.execute("analyze")
        print("\nVerificacion:")
        for tabla in tablas:
            n = con.execute(f"select count(*) from elecciones.{tabla}").fetchone()[0]
            print(f"  {tabla}: {n}")
        invalidas = con.execute(
            "select count(*) from elecciones.cantones where not st_isvalid(geom)").fetchone()[0]
        if invalidas:
            print(f"  AVISO: {invalidas} geometrias invalidas en cantones")


if __name__ == "__main__":
    main()
