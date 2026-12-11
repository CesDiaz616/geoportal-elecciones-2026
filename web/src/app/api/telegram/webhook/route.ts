import { timingSafeEqual } from "node:crypto";
import { NextResponse, connection } from "next/server";
import {
  desactivarSuscripcion,
  enviarMensaje,
  guardarSuscripcion,
  suscripcionActiva,
} from "@/lib/telegram";

type Actualizacion = {
  message?: {
    chat?: { id?: number; type?: string };
    from?: {
      is_bot?: boolean;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
    text?: string;
  };
};

const AYUDA =
  "Comandos disponibles:\n" +
  "/estado — consultar si recibes avisos\n" +
  "/stop — dejar de recibir avisos";

function coincide(recibido: string | null, esperado: string): boolean {
  if (!recibido) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

function texto(valor: string | undefined, maximo: number): string | null {
  const limpio = typeof valor === "string" ? valor.trim().replace(/\s+/g, " ") : "";
  return limpio ? limpio.slice(0, maximo) : null;
}

export async function POST(request: Request) {
  const secreto = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!secreto) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  if (!coincide(request.headers.get("x-telegram-bot-api-secret-token"), secreto)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let actualizacion: unknown;
  try {
    actualizacion = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const mensaje = (actualizacion as Actualizacion | null)?.message;
  const chatId = mensaje?.chat?.id;
  const chatPrivado = mensaje?.chat?.type === "private";
  const textoMensaje = typeof mensaje?.text === "string" ? mensaje.text.trim() : "";

  // Ignora grupos, canales y mensajes sin texto: el bot es solo para avisos
  // privados. Siempre se responde 200 para que Telegram no reintente.
  if (
    !Number.isInteger(chatId) ||
    !chatPrivado ||
    mensaje?.from?.is_bot ||
    !textoMensaje
  ) {
    return NextResponse.json({ ok: true });
  }

  const id = chatId as number;
  const [comandoConBot, codigo = ""] = textoMensaje.split(/\s+/);
  const comando = comandoConBot.split("@")[0].toLowerCase();

  try {
    await connection();

    if (comando === "/start") {
      const esperado = process.env.TELEGRAM_START_CODE?.trim();
      if (!esperado || !coincide(codigo, esperado)) {
        await enviarMensaje(
          id,
          "Este bot solo activa avisos con el enlace de invitación del equipo. " +
            "Pide el enlace a quien te lo compartió.",
        );
        return NextResponse.json({ ok: true });
      }

      const nombre = texto(
        [mensaje?.from?.first_name, mensaje?.from?.last_name]
          .filter(Boolean)
          .join(" "),
        120,
      );
      const usuario = mensaje?.from?.username
        ? `@${mensaje.from.username}`.slice(0, 64)
        : null;

      await guardarSuscripcion(id, nombre, usuario);
      await enviarMensaje(
        id,
        "Listo. Desde ahora recibirás aquí un aviso cuando se registre una " +
          "impugnación de prefecto o alcalde y cuando alguien la valide.\n\n" +
          "El aviso de alta incluye el folio, el territorio y el tipo; el de " +
          "validación, el estado y la respuesta pública. El detalle, el nombre " +
          "y el contacto quedan solo en la base.\n\n" +
          AYUDA,
      );
      return NextResponse.json({ ok: true });
    }

    if (comando === "/stop") {
      await desactivarSuscripcion(id);
      await enviarMensaje(
        id,
        "Listo. Ya no recibirás avisos. Puedes volver a activarlos con el " +
          "enlace de invitación del equipo.",
      );
      return NextResponse.json({ ok: true });
    }

    if (comando === "/estado") {
      const activa = await suscripcionActiva(id);
      await enviarMensaje(
        id,
        activa
          ? "Tus avisos están activos: recibirás un mensaje por cada impugnación nueva y por cada validación."
          : "No tienes avisos activos. Usa el enlace de invitación del equipo para activarlos.",
      );
      return NextResponse.json({ ok: true });
    }

    if (comando === "/ayuda" || comando === "/help") {
      await enviarMensaje(id, AYUDA);
    }

    return NextResponse.json({ ok: true });
  } catch {
    console.error("telegram: fallo al procesar el webhook");
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
