"""
Configura el webhook del bot de Telegram y muestra el enlace de invitacion.

Uso:
    .\\.venv\\Scripts\\python scripts\\telegram_configurar.py
    .\\.venv\\Scripts\\python scripts\\telegram_configurar.py --quitar

Lee las variables de web/.env.local (o del archivo indicado con --env):
    TELEGRAM_BOT_TOKEN=...
    TELEGRAM_WEBHOOK_SECRET=...
    TELEGRAM_START_CODE=...
    SITIO_URL=https://geoportal-elecciones-2026-nu.vercel.app

El token nunca se imprime. Este script no lo pide por chat: cada persona lo
escribe en su propio archivo, que Git ignora.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
SITIO_POR_DEFECTO = "https://geoportal-elecciones-2026-nu.vercel.app"
PATRON_CODIGO = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
PATRON_SECRETO = re.compile(r"^[A-Za-z0-9_-]{8,256}$")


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


def main() -> None:
    analizador = argparse.ArgumentParser(description=__doc__)
    analizador.add_argument(
        "--env",
        type=Path,
        default=RAIZ / "web" / ".env.local",
        help="Archivo con las variables (por defecto web/.env.local).",
    )
    analizador.add_argument(
        "--quitar",
        action="store_true",
        help="Elimina el webhook configurado.",
    )
    opciones = analizador.parse_args()

    env = leer_env(opciones.env)
    token = env.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        sys.exit("Falta TELEGRAM_BOT_TOKEN en el archivo de entorno.")

    bot = llamar(token, "getMe").get("result", {})
    usuario = str(bot.get("username", "")).strip()
    if not usuario:
        sys.exit("El bot no tiene nombre de usuario; revisalo en BotFather.")

    if opciones.quitar:
        llamar(token, "deleteWebhook", {"drop_pending_updates": False})
        print(f"Webhook eliminado para @{usuario}.")
        return

    secreto = env.get("TELEGRAM_WEBHOOK_SECRET", "").strip()
    codigo = env.get("TELEGRAM_START_CODE", "").strip()
    sitio = (env.get("SITIO_URL") or SITIO_POR_DEFECTO).strip().rstrip("/")

    if not PATRON_SECRETO.fullmatch(secreto):
        sys.exit(
            "TELEGRAM_WEBHOOK_SECRET debe tener entre 8 y 256 caracteres "
            "A-Z, a-z, 0-9, guion o guion bajo."
        )
    if not PATRON_CODIGO.fullmatch(codigo):
        sys.exit(
            "TELEGRAM_START_CODE debe tener entre 1 y 64 caracteres "
            "A-Z, a-z, 0-9, guion o guion bajo."
        )
    if not sitio.startswith("https://"):
        sys.exit("SITIO_URL debe empezar con https:// (Telegram lo exige).")

    webhook = f"{sitio}/api/telegram/webhook"
    llamar(
        token,
        "setWebhook",
        {
            "url": webhook,
            "secret_token": secreto,
            "allowed_updates": ["message"],
            "drop_pending_updates": False,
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

    enlace = f"https://t.me/{usuario}?start={codigo}"
    print()
    print("Enlace para compartir con el equipo:")
    print(enlace)
    print()
    print("Recuerda: el token y el secreto van tambien en Vercel (Production y")
    print("Preview) y el sitio se vuelve a desplegar. El enlace es lo unico que")
    print("se comparte; el token nunca.")


if __name__ == "__main__":
    main()
