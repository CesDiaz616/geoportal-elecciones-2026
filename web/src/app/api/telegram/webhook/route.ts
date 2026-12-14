import { timingSafeEqual } from "node:crypto";
import { NextResponse, connection } from "next/server";
import {
  consultarPrefectoProvincia,
  desactivarSuscripcion,
  editarMensaje,
  enviarMensaje,
  filtrarProvinciasPorNombre,
  guardarSuscripcion,
  listarProvinciasPrefecto,
  responderCallback,
  suscripcionActiva,
  tecladoProvincias,
  tecladoResultados,
  textoResultadosPrefecto,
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
  callback_query?: {
    id?: string;
    from?: { is_bot?: boolean };
    message?: {
      message_id?: number;
      chat?: { id?: number; type?: string };
    };
    data?: string;
  };
};

const ID_PROVINCIA = /^[A-Za-z0-9_-]{1,32}$/;

const AYUDA =
  "Comandos disponibles:\n" +
  "/prefectos — resultados de prefecto por provincia (también /resultados)\n" +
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

async function mostrarSelectorProvincias(
  chatId: number,
  messageId?: number,
  encabezado = "Selecciona una provincia para consultar los resultados de prefecto:",
): Promise<void> {
  const provincias = await listarProvinciasPrefecto();
  if (provincias.length === 0) {
    await enviarMensaje(chatId, "No hay provincias disponibles por el momento.");
    return;
  }

  const teclado = tecladoProvincias(provincias);
  if (messageId) {
    const resultado = await editarMensaje(chatId, messageId, encabezado, teclado);
    if (resultado !== "error") return;
  }
  await enviarMensaje(chatId, encabezado, teclado);
}

async function mostrarResultadosProvincia(
  chatId: number,
  provinciaId: string,
  messageId?: number,
): Promise<void> {
  if (!ID_PROVINCIA.test(provinciaId)) {
    await enviarMensaje(chatId, "Provincia no válida.");
    return;
  }

  const detalle = await consultarPrefectoProvincia(provinciaId);
  if (!detalle) {
    await enviarMensaje(
      chatId,
      "No se encontraron resultados de prefecto para esa provincia.",
    );
    return;
  }

  const texto = textoResultadosPrefecto(detalle);
  const teclado = tecladoResultados(provinciaId);
  if (messageId) {
    const resultado = await editarMensaje(chatId, messageId, texto, teclado);
    if (resultado !== "error") return;
  }
  await enviarMensaje(chatId, texto, teclado);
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

  const cuerpo = actualizacion as Actualizacion | null;
  const callback = cuerpo?.callback_query;

  if (callback) {
    const chatId = callback.message?.chat?.id;
    const chatPrivado = callback.message?.chat?.type === "private";
    const data = typeof callback.data === "string" ? callback.data : "";

    if (callback.id) {
      await responderCallback(callback.id);
    }

    if (!Number.isInteger(chatId) || !chatPrivado || callback.from?.is_bot || !data) {
      return NextResponse.json({ ok: true });
    }

    try {
      await connection();
      const id = chatId as number;
      const messageId = callback.message?.message_id;

      if (data === "pref:lista") {
        await mostrarSelectorProvincias(id, messageId);
      } else if (data.startsWith("pref:")) {
        await mostrarResultadosProvincia(id, data.slice("pref:".length), messageId);
      }

      return NextResponse.json({ ok: true });
    } catch {
      console.error("telegram: fallo al procesar el boton");
      return NextResponse.json({ ok: false }, { status: 500 });
    }
  }

  const mensaje = cuerpo?.message;
  const chatId = mensaje?.chat?.id;
  const chatPrivado = mensaje?.chat?.type === "private";
  const textoMensaje = typeof mensaje?.text === "string" ? mensaje.text.trim() : "";

  // Ignora grupos, canales y mensajes sin texto: el bot es solo para chats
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
  const argumento = textoMensaje.slice(comandoConBot.length).trim();

  try {
    await connection();

    if (comando === "/start") {
      const esperado = process.env.TELEGRAM_START_CODE?.trim();
      if (!esperado || !coincide(codigo, esperado)) {
        await enviarMensaje(
          id,
          "Este bot solo activa avisos con el enlace de invitación del equipo. " +
            "Pide el enlace a quien te lo compartió.\n\n" +
            "Si deseas consultar resultados de prefecto, usa /prefectos.",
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

    if (
      comando === "/prefectos" ||
      comando === "/prefecto" ||
      comando === "/resultados"
    ) {
      if (!argumento) {
        await mostrarSelectorProvincias(id);
        return NextResponse.json({ ok: true });
      }

      const provincias = await listarProvinciasPrefecto();
      const coincidencias = filtrarProvinciasPorNombre(provincias, argumento);

      if (coincidencias.length === 1) {
        await mostrarResultadosProvincia(id, coincidencias[0].id);
      } else if (coincidencias.length > 1) {
        await enviarMensaje(
          id,
          "Varias provincias coinciden con tu búsqueda. Selecciona una:",
          tecladoProvincias(coincidencias),
        );
      } else {
        await enviarMensaje(
          id,
          "No encontré esa provincia. Selecciona una de la lista:",
          tecladoProvincias(provincias),
        );
      }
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
