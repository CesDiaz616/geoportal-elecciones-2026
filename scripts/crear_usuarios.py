"""
Crea los 5 usuarios iniciales del geoportal con sus permisos por dignidad.

Uso:
    .\\.venv\\Scripts\\python scripts\\crear_usuarios.py
    .\\.venv\\Scripts\\python scripts\\crear_usuarios.py --restablecer

Lee DATABASE_URL_SESION de .env.supabase. Genera claves aleatorias y guarda
una copia local en CREDENCIALES_USUARIOS.md (ignorado por Git).
"""

from __future__ import annotations

import argparse
import hashlib
import secrets
import sys
from pathlib import Path
import psycopg

RAIZ = Path(__file__).resolve().parent.parent
SALIDA_LOCAL = RAIZ / "CREDENCIALES_USUARIOS.md"

USUARIOS = [
    {
        "usuario": "admin",
        "nombre": "Administrador general",
        "rol": "admin",
        "dignidades": [18, 17, 22],
        "detalle": "Alcaldes (18), Prefectos (17), Juntas parroquiales (22) + gestión de usuarios",
    },
    {
        "usuario": "alcaldes",
        "nombre": "Consulta Alcaldes",
        "rol": "consulta",
        "dignidades": [18],
        "detalle": "Solo Alcaldes (18)",
    },
    {
        "usuario": "prefectos",
        "nombre": "Consulta Prefectos",
        "rol": "consulta",
        "dignidades": [17],
        "detalle": "Solo Prefectos (17)",
    },
    {
        "usuario": "juntas",
        "nombre": "Consulta Juntas Parroquiales",
        "rol": "consulta",
        "dignidades": [22],
        "detalle": "Solo Juntas parroquiales (22)",
    },
    {
        "usuario": "seccional",
        "nombre": "Consulta Alcaldes y Prefectos",
        "rol": "consulta",
        "dignidades": [18, 17],
        "detalle": "Alcaldes (18) y Prefectos (17)",
    },
]


def leer_env(ruta: Path) -> dict[str, str]:
    if not ruta.is_file():
        sys.exit(f"No existe {ruta}.")
    datos: dict[str, str] = {}
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        limpia = linea.strip()
        if not limpia or limpia.startswith("#") or "=" not in limpia:
            continue
        clave, valor = limpia.split("=", 1)
        datos[clave.strip()] = valor.strip().strip('"').strip("'")
    return datos


def cifrar_clave(clave: str) -> str:
    """Mismo formato scrypt que verifica web/src/lib/auth.ts."""
    salt = secrets.token_bytes(16)
    derivado = hashlib.scrypt(
        clave.encode("utf-8"),
        salt=salt,
        n=16384,
        r=8,
        p=1,
        dklen=64,
    )
    return f"scrypt${salt.hex()}${derivado.hex()}"


def main() -> None:
    analizador = argparse.ArgumentParser(description=__doc__)
    analizador.add_argument(
        "--restablecer",
        action="store_true",
        help="Genera claves nuevas incluso para usuarios ya existentes.",
    )
    opciones = analizador.parse_args()

    url = leer_env(RAIZ / ".env.supabase").get("DATABASE_URL_SESION", "").strip()
    if not url:
        sys.exit("Falta DATABASE_URL_SESION en .env.supabase")

    creados: list[dict[str, str]] = []

    with psycopg.connect(url, connect_timeout=20) as con:
        with con.transaction():
            for item in USUARIOS:
                existente = con.execute(
                    "select id from elecciones.usuarios where usuario = %s",
                    (item["usuario"],),
                ).fetchone()

                if existente and not opciones.restablecer:
                    print(f"= {item['usuario']} (ya existe)")
                    continue

                clave = secrets.token_urlsafe(12)
                clave_hash = cifrar_clave(clave)

                if existente:
                    con.execute(
                        """
                        update elecciones.usuarios
                           set nombre = %s,
                               rol = %s,
                               dignidades = %s::smallint[],
                               clave_hash = %s,
                               activo = true
                         where usuario = %s
                        """,
                        (
                            item["nombre"],
                            item["rol"],
                            item["dignidades"],
                            clave_hash,
                            item["usuario"],
                        ),
                    )
                    print(f"* {item['usuario']} (clave restablecida)")
                else:
                    con.execute(
                        """
                        insert into elecciones.usuarios
                          (usuario, nombre, rol, dignidades, clave_hash, activo)
                        values (%s, %s, %s, %s::smallint[], %s, true)
                        """,
                        (
                            item["usuario"],
                            item["nombre"],
                            item["rol"],
                            item["dignidades"],
                            clave_hash,
                        ),
                    )
                    print(f"+ {item['usuario']} (creado)")

                creados.append(
                    {
                        "usuario": item["usuario"],
                        "nombre": item["nombre"],
                        "rol": item["rol"],
                        "detalle": item["detalle"],
                        "clave": clave,
                    }
                )

    if creados:
        lineas = [
            "# Credenciales locales de usuarios del geoportal",
            "",
            "Documento local (ignorado por Git via `.gitignore`).",
            "",
            "| Usuario | Contraseña | Rol | Dignidades permitidas |",
            "|---|---|---|---|",
        ]
        for c in creados:
            lineas.append(
                f"| `{c['usuario']}` | `{c['clave']}` | {c['rol']} | {c['detalle']} |"
            )
        SALIDA_LOCAL.write_text("\n".join(lineas) + "\n", encoding="utf-8")
        print(f"\nCredenciales guardadas localmente en {SALIDA_LOCAL.name} (no va a Git).")
    else:
        print("\nNo se generaron claves nuevas (usa --restablecer para rotarlas).")


if __name__ == "__main__":
    main()
