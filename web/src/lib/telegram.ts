import "server-only";
import { filas, unaFila } from "@/lib/db";
import type { DetalleTerritorio } from "@/lib/tipos";
import { formatear, formatearPorc } from "@/lib/tipos";

const API =
  process.env.NODE_ENV !== "production" && process.env.TELEGRAM_API_BASE
    ? process.env.TELEGRAM_API_BASE.replace(/\/+$/, "")
    : "https://api.telegram.org";

export type BotonInline = {
  text: string;
  callback_data: string;
};

export type TecladoInline = {
  inline_keyboard: BotonInline[][];
};

export type ProvinciaPrefecto = {
  id: string;
  territorio: string;
};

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
  replyMarkup?: TecladoInline,
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return false;

  const carga: Record<string, unknown> = {
    chat_id: chatId,
    text: texto,
    disable_web_page_preview: true,
  };
  if (replyMarkup) {
    carga.reply_markup = replyMarkup;
  }

  try {
    const respuesta = await fetch(`${API}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(carga),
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

export type ResultadoEdicion = "ok" | "sin_cambios" | "error";

/**
 * Edita un mensaje ya enviado. Devuelve "sin_cambios" cuando Telegram rechaza
 * la edicion porque el texto es identico, y "error" cuando hay que reenviar.
 */
export async function editarMensaje(
  chatId: number | string,
  messageId: number,
  texto: string,
  replyMarkup?: TecladoInline,
): Promise<ResultadoEdicion> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !Number.isInteger(messageId)) return "error";

  const carga: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text: texto,
    disable_web_page_preview: true,
  };
  if (replyMarkup) {
    carga.reply_markup = replyMarkup;
  }

  try {
    const respuesta = await fetch(`${API}/bot${token}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(carga),
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });

    if (respuesta.ok) return "ok";

    // Telegram responde 400 cuando el texto no cambio; no es un fallo real.
    const detalle = await respuesta.json().catch(() => null);
    const descripcion =
      detalle && typeof detalle.description === "string" ? detalle.description : "";
    if (descripcion.includes("message is not modified")) return "sin_cambios";

    console.error("telegram: editMessageText respondio", respuesta.status);
    return "error";
  } catch {
    console.error("telegram: no se pudo conectar con la API");
    return "error";
  }
}

/** Cierra el indicador de carga de un boton inline en Telegram. */
export async function responderCallback(
  callbackQueryId: string,
  texto?: string,
): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !callbackQueryId) return;

  try {
    await fetch(`${API}/bot${token}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        texto
          ? { callback_query_id: callbackQueryId, text: texto }
          : { callback_query_id: callbackQueryId },
      ),
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
  } catch {
    // No bloquea la respuesta al chat si Telegram demora en responder.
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

type AvisoBase = {
  folio: string;
  dignidad: string;
  nivel: string;
  territorio: string;
  provincia: string | null;
  canton: string | null;
  candidato: string | null;
  organizacion: string | null;
  tipo: string;
};

type AvisoImpugnacion = AvisoBase & {
  creado_en: string | Date;
};

type AvisoCambio = AvisoBase & {
  estado: string;
  respuesta: string | null;
  actualizado_en: string | Date;
};

const TIPOS: Record<string, string> = {
  impugnacion: "Impugnación",
  revision_actas: "Revisión de actas",
  recuento: "Solicitud de recuento",
  nulidad: "Nulidad de votos",
  otra: "Otra observación",
};

const ESTADOS: Record<string, string> = {
  recibida: "Recibida",
  en_revision: "En revisión",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
};

const FECHA = new Intl.DateTimeFormat("es-EC", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Guayaquil",
});

function lugar(a: AvisoBase): string {
  if (a.nivel === "CANTON" && a.provincia) {
    return `${a.territorio} · ${a.provincia}`;
  }
  return a.territorio;
}

function fechaTexto(valor: string | Date): string | null {
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : FECHA.format(fecha);
}

/** Chats suscritos mas el chat fijo del responsable, si esta configurado. */
async function destinatarios(): Promise<string[]> {
  const lista = new Set<string>();

  try {
    const suscriptores = await filas<{ chat_id: string }>(
      `select chat_id::text
         from elecciones.telegram_suscripciones
        where activo = true`,
    );
    for (const s of suscriptores) lista.add(s.chat_id);
  } catch {
    console.error("telegram: no se pudieron leer las suscripciones");
  }

  const fijo = process.env.TELEGRAM_CHAT_ID?.trim();
  if (fijo) lista.add(fijo);

  return [...lista];
}

/** Envia el mismo texto a todos los destinatarios, en grupos pequenos. */
async function avisar(texto: string): Promise<void> {
  if (!telegramConfigurado()) return;

  const lista = await destinatarios();
  if (lista.length === 0) return;

  // Envios en grupos pequenos para no disparar el limite de Telegram.
  for (let i = 0; i < lista.length; i += 5) {
    await Promise.all(
      lista.slice(i, i + 5).map((chatId) => enviarMensaje(chatId, texto)),
    );
  }
}

function textoAlta(a: AvisoImpugnacion): string {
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

  const fecha = fechaTexto(a.creado_en);
  if (fecha) lineas.push(`Recibida: ${fecha}`);

  lineas.push(
    "",
    "El detalle, el nombre y el contacto están solo en la base.",
    "Revisa el caso en Supabase.",
  );

  return lineas.join("\n");
}

function textoCambio(a: AvisoCambio): string {
  const resuelta = a.estado === "aceptada" || a.estado === "rechazada";
  const lineas = [
    resuelta ? "Impugnación validada" : "Impugnación actualizada",
    "",
    `Folio: ${a.folio}`,
    `Dignidad: ${a.dignidad}`,
    `Territorio: ${lugar(a)}`,
    `Estado: ${ESTADOS[a.estado] ?? a.estado}`,
  ];

  if (a.candidato) {
    lineas.push(
      `Candidato: ${a.candidato}${a.organizacion ? ` · ${a.organizacion}` : ""}`,
    );
  }

  if (a.respuesta) {
    lineas.push("", `Respuesta pública: ${a.respuesta}`);
  }

  const fecha = fechaTexto(a.actualizado_en);
  if (fecha) lineas.push("", `Actualizada: ${fecha}`);

  lineas.push(
    "",
    "El detalle, el nombre y el contacto están solo en la base.",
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
  await avisar(textoAlta(aviso));
}

/**
 * Avisa cuando una impugnacion cambia de estado o recibe respuesta publica.
 * Lo llama la base mediante /api/telegram/validacion, no el navegador.
 */
export async function notificarCambioImpugnacion(
  aviso: AvisoCambio,
): Promise<void> {
  await avisar(textoCambio(aviso));
}

function normalizarTexto(valor: string): string {
  return valor
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lista las provincias que tienen resultados de prefecto (dignidad 17). */
export async function listarProvinciasPrefecto(): Promise<ProvinciaPrefecto[]> {
  return filas<ProvinciaPrefecto>(
    `select id, territorio
       from elecciones.territorios
      where cod_dignidad = 17
        and nivel = 'PROVINCIA'
      order by territorio asc`,
  );
}

/** Obtiene el detalle completo de resultados de prefecto para una provincia. */
export async function consultarPrefectoProvincia(
  id: string,
): Promise<DetalleTerritorio | null> {
  const fila = await unaFila<{ detalle: DetalleTerritorio | null }>(
    `select elecciones.detalle($1::text, 17) as detalle`,
    [id],
  );
  if (!fila?.detalle?.territorio) return null;
  return fila.detalle;
}

/** Busca provincias por nombre (sin distinguir tildes ni mayusculas). */
export function filtrarProvinciasPorNombre(
  provincias: ProvinciaPrefecto[],
  consulta: string,
): ProvinciaPrefecto[] {
  const q = normalizarTexto(consulta);
  if (!q) return [];
  const exactas = provincias.filter((p) => normalizarTexto(p.territorio) === q);
  if (exactas.length > 0) return exactas;
  return provincias.filter((p) => normalizarTexto(p.territorio).includes(q));
}

/** Arma un teclado inline en dos columnas para elegir una provincia. */
export function tecladoProvincias(
  provincias: ProvinciaPrefecto[],
): TecladoInline {
  const teclado: BotonInline[][] = [];
  for (let i = 0; i < provincias.length; i += 2) {
    const fila: BotonInline[] = [
      {
        text: provincias[i].territorio,
        callback_data: `pref:${provincias[i].id}`,
      },
    ];
    if (provincias[i + 1]) {
      fila.push({
        text: provincias[i + 1].territorio,
        callback_data: `pref:${provincias[i + 1].id}`,
      });
    }
    teclado.push(fila);
  }
  return { inline_keyboard: teclado };
}

export function tecladoResultados(provinciaId: string): TecladoInline {
  return {
    inline_keyboard: [
      [{ text: "🔄 Actualizar", callback_data: `pref:${provinciaId}` }],
      [{ text: "← Elegir otra provincia", callback_data: "pref:lista" }],
    ],
  };
}

function numero(valor: number | null | undefined): string {
  return typeof valor === "number" ? formatear.format(valor) : "—";
}

function porcentaje(valor: number | null | undefined): string {
  return typeof valor === "number" ? `${formatearPorc.format(valor)}%` : "—";
}

/** Formatea los resultados de prefecto de una provincia en texto plano para Telegram. */
export function textoResultadosPrefecto(detalle: DetalleTerritorio): string {
  const t = detalle.territorio;
  const lineas: string[] = [`Prefectura — ${t.territorio}`];

  if (t.corte_cne) {
    lineas.push(`Corte CNE: ${t.corte_cne}`);
  }

  const candidatos = detalle.candidatos ?? [];
  if (candidatos.length === 0) {
    lineas.push("", "Sin resultados registrados para esta provincia.");
  } else {
    const ganador = candidatos[0];
    lineas.push(
      "",
      `Ganador: ${ganador.candidato ?? "—"}`,
      `Organización: ${ganador.organizacion ?? "—"}`,
      `Resultado: ${porcentaje(ganador.porcentaje)} (${numero(ganador.votos)} votos)`,
      "",
      `Candidaturas (${candidatos.length}):`,
    );

    for (const c of candidatos) {
      const nombre = c.candidato ?? c.organizacion ?? "—";
      const org = c.candidato && c.organizacion ? ` · ${c.organizacion}` : "";
      const linea = `${c.puesto}. ${nombre}${org} — ${porcentaje(c.porcentaje)} (${numero(c.votos)})`;
      // Limite de Telegram: 4096 caracteres por mensaje.
      if (lineas.join("\n").length + linea.length + 260 > 4096) {
        lineas.push("…");
        break;
      }
      lineas.push(linea);
    }
  }

  lineas.push(
    "",
    "Totales:",
    `Participación: ${porcentaje(t.participacion)} (${numero(t.sufragantes)} / ${numero(t.electores)})`,
    `Votos válidos: ${numero(t.votos_validos)} · Blancos: ${numero(t.blancos)} · Nulos: ${numero(t.nulos)}`,
    `Actas válidas: ${numero(t.actas_validas)} · Con novedad: ${numero(t.actas_novedad)} · Pendientes: ${numero(t.actas_pendientes)}`,
  );

  return lineas.join("\n");
}
