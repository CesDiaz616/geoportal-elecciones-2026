"""Aplica las migraciones de db/migrations en orden.

Uso:
    .venv\\Scripts\\python db\\aplicar.py

Lee la cadena de conexion de .env.supabase (DATABASE_URL_SESION).
Registra cada archivo aplicado en elecciones.schema_migraciones.
"""
from pathlib import Path
import sys
import psycopg

RAIZ = Path(__file__).resolve().parent.parent
MIGRACIONES = RAIZ / "db" / "migrations"


def leer_env():
    env = {}
    for linea in (RAIZ / ".env.supabase").read_text(encoding="utf-8").splitlines():
        if "=" in linea and not linea.strip().startswith("#"):
            k, v = linea.split("=", 1)
            env[k.strip()] = v.strip()
    return env


def main():
    env = leer_env()
    url = env.get("DATABASE_URL_SESION")
    if not url:
        sys.exit("Falta DATABASE_URL_SESION en .env.supabase")

    archivos = sorted(MIGRACIONES.glob("*.sql"))
    if not archivos:
        sys.exit("No hay migraciones en db/migrations")

    with psycopg.connect(url, connect_timeout=20) as con:
        con.execute("create schema if not exists elecciones")
        con.execute(
            """create table if not exists elecciones.schema_migraciones (
                   nombre text primary key,
                   aplicada_en timestamptz not null default now())"""
        )
        con.commit()
        aplicadas = {r[0] for r in con.execute(
            "select nombre from elecciones.schema_migraciones")}

        for archivo in archivos:
            if archivo.name in aplicadas:
                print(f"= {archivo.name} (ya aplicada)")
                continue
            print(f"+ {archivo.name}")
            sql = archivo.read_text(encoding="utf-8")
            with con.transaction():
                con.execute(sql)
                con.execute(
                    "insert into elecciones.schema_migraciones (nombre) values (%s)",
                    (archivo.name,),
                )
        print("Migraciones al dia.")


if __name__ == "__main__":
    main()
