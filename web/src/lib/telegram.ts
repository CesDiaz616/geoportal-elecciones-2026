import "server-only";
import { filas, unaFila } from "@/lib/db";

const API = "https://api.telegram.org";

export function telegramConfigurado(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

/**
 * Envia un mensaje de texto plano. No usa parse_mode: el contenido incluye
 * nombres que vienen de la base y no deben interpretarse como HTML.
 * Devuelve false si falta el token o si Telegram rechaza el envio.
 */
export async function enviarMensaje(
  chatId: number | string,
  texto: string,
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return false;

  try {
    const respuesta = await fetch(`${API}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: texto,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });

    if (!respuesta.ok) {
      // No se registra el cuerpo: podria repetir el token en un error de ruta.
      console.error("telegram: sendMessage respondio", respuesta.status);
      return false;
    }
    return true;
  } catch {
    console.error("telegram: no se pudo conectar con la API");
    return false;
  }
}

export async function guardarSuscripcion(
  chatId: number,
  nombre: string | null,
  usuario: string | null,
): Promise<void> {
  await unaFila(
    `insert into elecciones.telegram_suscripciones (chat_id, nombre, usuario, activo)
     values ($1, $2, $3, true)
     on conflict (chat_id) do update
        set nombre = excluded.nombre,
            usuario = excluded.usuario,
            activo = true,
            actualizado_en = now()
     returning chat_id`,
    [chatId, nombre, usuario],
  );
}

export async function desactivarSuscripcion(chatId: number): Promise<void> {
  await unaFila(
    `update elecciones.telegram_suscripciones
        set activo = false
      where chat_id = $1
      returning chat_id`,
    [chatId],
  );
}

export async function suscripcionActiva(chatId: number): Promise<boolean> {
  const fila = await unaFila<{ activo: boolean }>(
    `select activo
       from elecciones.telegram_suscripciones
      where chat_id = $1
      limit 1`,
    [chatId],
  );
  return fila?.activo === true;
}

type AvisoImpugnacion = {
  folio: string;
  dignidad: string;
  nivel: string;
  territorio: string;
  provincia: string | null;
  canton: string | null;
  candidato: string | null;
  organizacion: string | null;
  tipo: string;
  creado_en: string | Date;
};

const TIPOS: Record<string, string> = {
  impugnacion: "Impugnación",
  revision_actas: "Revisión de actas",
  recuento: "Solicitud de recuento",
  nulidad: "Nulidad de votos",
  otra: "Otra observación",
};

const FECHA = new Intl.DateTimeFormat("es-EC", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Guayaquil",
});

function lugar(a: AvisoImpugnacion): string {
  if (a.nivel === "CANTON" && a.provincia) {
    return `${a.territorio} · ${a.provincia}`;
  }
  return a.territorio;
}

function textoAviso(a: AvisoImpugnacion): string {
  const lineas = [
    "Nueva impugnación registrada",
    "",
    `Folio: ${a.folio}`,
    `Dignidad: ${a.dignidad}`,
    `Territorio: ${lugar(a)}`,
    `Tipo: ${TIPOS[a.tipo] ?? a.tipo}`,
  ];

  if (a.candidato) {
    lineas.push(
      `Candidato: ${a.candidato}${a.organizacion ? ` · ${a.organizacion}` : ""}`,
    );
  }

  const fecha = new Date(a.creado_en);
  if (!Number.isNaN(fecha.getTime())) {
    lineas.push(`Recibida: ${FECHA.format(fecha)}`);
  }

  lineas.push(
    "",
    "El detalle, el nombre y el contacto están solo en la base.",
    "Revisa el caso en Supabase.",
  );

  return lineas.join("\n");
}

/**
 * Avisa a los chats suscritos y, si existe, al chat fijo de TELEGRAM_CHAT_ID.
 * Se ejecuta despues de responder al formulario; un fallo aqui no afecta
 * el registro de la impugnacion.
 */
export async function notificarNuevaImpugnacion(
  aviso: AvisoImpugnacion,
): Promise<void> {
  if (!telegramConfigurado()) return;

  const destinatarios = new Set<string>();

  try {
    const suscriptores = await filas<{ chat_id: string }>(
      `select chat_id::text
         from elecciones.telegram_suscripciones
        where activo = true`,
    );
    for (const s of suscriptores) destinatarios.add(s.chat_id);
  } catch {
    console.error("telegram: no se pudieron leer las suscripciones");
  }

  const fijo = process.env.TELEGRAM_CHAT_ID?.trim();
  if (fijo) destinatarios.add(fijo);

  if (destinatarios.size === 0) return;

  const texto = textoAviso(aviso);
  const lista = [...destinatarios];

  // Envios en grupos pequenos para no disparar el limite de Telegram.
  for (let i = 0; i < lista.length; i += 5) {
    await Promise.all(
      lista.slice(i, i + 5).map((chatId) => enviarMensaje(chatId, texto)),
    );
  }
}
