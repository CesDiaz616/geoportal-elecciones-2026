"""
Prepara y configura el bot de Telegram para los avisos de impugnaciones.

Uso:
    # 1. Genera el secreto y el codigo si faltan y muestra el enlace
    .\\.venv\\Scripts\\python scripts\\telegram_configurar.py --generar

    # 2. Despues de cargar las variables en Vercel y desplegar:
    .\\.venv\\Scripts\\python scripts\\telegram_configurar.py

    # Para quitar el webhook y desactivar los avisos de validacion:
    .\\.venv\\Scripts\\python scripts\\telegram_configurar.py --quitar

Lee y completa web/.env.local (o el archivo indicado con --env):
    TELEGRAM_BOT_TOKEN=...
    TELEGRAM_WEBHOOK_SECRET=...
    TELEGRAM_AVISOS_SECRET=...
    TELEGRAM_START_CODE=...
    SITIO_URL=https://geoportal-elecciones-2026-nu.vercel.app

El token nunca se imprime. Los secretos tampoco: solo se escriben en el
archivo y, el de avisos, en Supabase Vault. El enlace de invitacion si se
muestra, porque esta pensado para compartirlo.
"""

from __future__ import annotations

import argparse
import json
import re
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
SITIO_POR_DEFECTO = "https://geoportal-elecciones-2026-nu.vercel.app"
PATRON_CODIGO = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
PATRON_SECRETO = re.compile(r"^[A-Za-z0-9_-]{8,256}$")
NOMBRE_SECRETO = "telegram_avisos_secreto"


def leer_env(ruta: Path) -> dict[str, str]:
    if not ruta.is_file():
        sys.exit(
            f"No existe {ruta}. Copia ahi las variables de Telegram "
            "(el archivo no se sube a Git)."
        )

    datos: dict[str, str] = {}
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        limpia = linea.strip()
        if not limpia or limpia.startswith("#") or "=" not in limpia:
            continue
        clave, valor = limpia.split("=", 1)
        datos[clave.strip()] = valor.strip().strip('"').strip("'")
    return datos


def guardar_valores(ruta: Path, cambios: dict[str, str]) -> None:
    """Reemplaza las claves existentes o las agrega al final, sin duplicar."""
    pendientes = dict(cambios)
    salida: list[str] = []

    for linea in ruta.read_text(encoding="utf-8").splitlines():
        limpia = linea.strip()
        if limpia and not limpia.startswith("#") and "=" in linea:
            clave = linea.split("=", 1)[0].strip()
            if clave in pendientes:
                salida.append(f"{clave}={pendientes.pop(clave)}")
                continue
        salida.append(linea)

    if pendientes:
        if salida and salida[-1].strip():
            salida.append("")
        salida.append("# Telegram")
        for clave, valor in pendientes.items():
            salida.append(f"{clave}={valor}")

    ruta.write_text("\n".join(salida) + "\n", encoding="utf-8")


def llamar(token: str, metodo: str, datos: dict | None = None) -> dict:
    url = f"https://api.telegram.org/bot{token}/{metodo}"
    cuerpo = json.dumps(datos).encode("utf-8") if datos is not None else None
    peticion = urllib.request.Request(
        url,
        data=cuerpo,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(peticion, timeout=30) as respuesta:
            return json.load(respuesta)
    except urllib.error.HTTPError as error:
        # El detalle de Telegram no incluye el token; la URL si lo llevaria.
        try:
            detalle = json.load(error).get("description", "error")
        except Exception:
            detalle = "error"
        sys.exit(f"Telegram rechazo {metodo}: {detalle}")
    except urllib.error.URLError as error:
        sys.exit(f"No se pudo conectar con Telegram: {error.reason}")


def conectar_base():
    """Abre la conexion de sesion que configura Vault y el sitio del aviso."""
    ruta = RAIZ / ".env.supabase"
    if not ruta.is_file():
        return None, "no existe .env.supabase"

    datos = leer_env(ruta)
    url = datos.get("DATABASE_URL_SESION", "").strip()
    if not url:
        return None, "falta DATABASE_URL_SESION"

    try:
        import psycopg
    except ImportError:
        return None, "falta psycopg en el entorno de Python"

    try:
        return psycopg.connect(url, connect_timeout=20), None
    except Exception as error:
        return None, f"no se pudo conectar: {type(error).__name__}"


def sincronizar_base(secreto: str, sitio: str) -> None:
    """Guarda el secreto en Vault y el sitio en la tabla de configuracion."""
    con, problema = conectar_base()
    if con is None:
        print(f"Aviso: no se configuro el aviso de validacion ({problema}).")
        return

    try:
        with con:
            fila = con.execute(
                "select id from vault.secrets where name = %s",
                (NOMBRE_SECRETO,),
            ).fetchone()
            if fila:
                con.execute(
                    "select vault.update_secret(%s, %s, %s, %s)",
                    (
                        fila[0],
                        secreto,
                        NOMBRE_SECRETO,
                        "Clave interna para avisos de validacion",
                    ),
                )
            else:
                con.execute(
                    "select vault.create_secret(%s, %s, %s)",
                    (
                        secreto,
                        NOMBRE_SECRETO,
                        "Clave interna para avisos de validacion",
                    ),
                )

            con.execute(
                """
                insert into elecciones.telegram_config (id, sitio_url)
                values (1, %s)
                on conflict (id) do update
                   set sitio_url = excluded.sitio_url,
                       actualizado_en = now()
                """,
                (sitio,),
            )
        print("Base: aviso de validacion configurado.")
    except Exception as error:
        print(f"Aviso: no se configuro el aviso de validacion ({error}).")
    finally:
        con.close()


def desactivar_base() -> None:
    """Elimina el secreto de Vault para que la base deje de avisar."""
    con, problema = conectar_base()
    if con is None:
        print(f"Aviso: no se pudo desactivar el aviso ({problema}).")
        return

    try:
        with con:
            con.execute(
                "delete from vault.secrets where name = %s",
                (NOMBRE_SECRETO,),
            )
        print("Base: avisos de validacion desactivados.")
    except Exception as error:
        print(f"Aviso: no se pudo desactivar el aviso ({error}).")
    finally:
        con.close()


def main() -> None:
    analizador = argparse.ArgumentParser(description=__doc__)
    analizador.add_argument(
        "--env",
        type=Path,
        default=RAIZ / "web" / ".env.local",
        help="Archivo con las variables (por defecto web/.env.local).",
    )
    analizador.add_argument(
        "--generar",
        action="store_true",
        help="Genera secretos y codigo si faltan, sin tocar el webhook.",
    )
    analizador.add_argument(
        "--quitar",
        action="store_true",
        help="Elimina el webhook y desactiva los avisos de validacion.",
    )
    opciones = analizador.parse_args()

    env = leer_env(opciones.env)
    token = env.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        sys.exit(
            "Falta TELEGRAM_BOT_TOKEN en web/.env.local.\n"
            "Crealo en @BotFather y pegalo ahi; no lo compartas por chat."
        )

    bot = llamar(token, "getMe").get("result", {})
    usuario = str(bot.get("username", "")).strip()
    if not usuario:
        sys.exit("El bot no tiene nombre de usuario; revisalo en BotFather.")

    if opciones.quitar:
        llamar(token, "deleteWebhook", {"drop_pending_updates": False})
        desactivar_base()
        print(f"Webhook eliminado para @{usuario}.")
        return

    # Completa lo que falte sin tocar el token.
    cambios: dict[str, str] = {}
    if not env.get("TELEGRAM_WEBHOOK_SECRET", "").strip():
        cambios["TELEGRAM_WEBHOOK_SECRET"] = secrets.token_urlsafe(32)
    if not env.get("TELEGRAM_AVISOS_SECRET", "").strip():
        cambios["TELEGRAM_AVISOS_SECRET"] = secrets.token_urlsafe(32)
    if not env.get("TELEGRAM_START_CODE", "").strip():
        cambios["TELEGRAM_START_CODE"] = f"gp26-{secrets.token_hex(3)}"
    if not env.get("SITIO_URL", "").strip():
        cambios["SITIO_URL"] = SITIO_POR_DEFECTO

    if cambios:
        guardar_valores(opciones.env, cambios)
        env.update(cambios)
        print(f"Se agregaron a {opciones.env}: {', '.join(cambios)}.")

    webhook_secreto = env.get("TELEGRAM_WEBHOOK_SECRET", "").strip()
    avisos_secreto = env.get("TELEGRAM_AVISOS_SECRET", "").strip()
    codigo = env.get("TELEGRAM_START_CODE", "").strip()
    sitio = (env.get("SITIO_URL") or SITIO_POR_DEFECTO).strip().rstrip("/")

    if not PATRON_SECRETO.fullmatch(webhook_secreto):
        sys.exit(
            "TELEGRAM_WEBHOOK_SECRET debe tener entre 8 y 256 caracteres "
            "A-Z, a-z, 0-9, guion o guion bajo."
        )
    if not PATRON_SECRETO.fullmatch(avisos_secreto):
        sys.exit(
            "TELEGRAM_AVISOS_SECRET debe tener entre 8 y 256 caracteres "
            "A-Z, a-z, 0-9, guion o guion bajo."
        )
    if not PATRON_CODIGO.fullmatch(codigo):
        sys.exit(
            "TELEGRAM_START_CODE debe tener entre 1 y 64 caracteres "
            "A-Z, a-z, 0-9, guion o guion bajo."
        )
    if not sitio.startswith("https://"):
        sys.exit("SITIO_URL debe empezar con https:// (Telegram lo exige).")

    enlace = f"https://t.me/{usuario}?start={codigo}"

    if opciones.generar:
        print()
        print(f"Bot: @{usuario}")
        print("Enlace para compartir con el equipo:")
        print(enlace)
        print()
        print("Falta configurar el webhook. Copia estas variables a Vercel")
        print("(Production y Preview), vuelve a desplegar y ejecuta este")
        print("script sin --generar:")
        print(
            "  TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, "
            "TELEGRAM_AVISOS_SECRET, TELEGRAM_START_CODE"
        )
        return

    webhook = f"{sitio}/api/telegram/webhook"
    llamar(
        token,
        "setWebhook",
        {
            "url": webhook,
            "secret_token": webhook_secreto,
            "allowed_updates": ["message", "callback_query"],
            "drop_pending_updates": False,
        },
    )

    llamar(
        token,
        "setMyCommands",
        {
            "commands": [
                {"command": "prefectos", "description": "Resultados de prefecto por provincia"},
                {"command": "estado", "description": "Consultar si recibes avisos"},
                {"command": "stop", "description": "Dejar de recibir avisos"},
                {"command": "ayuda", "description": "Ver comandos disponibles"},
            ],
            "scope": {"type": "all_private_chats"},
        },
    )

    info = llamar(token, "getWebhookInfo").get("result", {})
    print(f"Bot: @{usuario}")
    print(f"Webhook: {webhook}")
    print(f"Estado: {info.get('url') or 'sin webhook'}")
    if info.get("last_error_message"):
        print(f"Ultimo error de Telegram: {info['last_error_message']}")
    if info.get("pending_update_count"):
        print(f"Actualizaciones pendientes: {info['pending_update_count']}")

    # La base avisa de las validaciones llamando al sitio con este secreto.
    sincronizar_base(avisos_secreto, sitio)

    print()
    print("Enlace para compartir con el equipo:")
    print(enlace)
    print()
    print("Recuerda: el token y los secretos van tambien en Vercel (Production")
    print("y Preview) y el sitio se vuelve a desplegar. El enlace es lo unico")
    print("que se comparte; el token nunca.")


if __name__ == "__main__":
    main()
