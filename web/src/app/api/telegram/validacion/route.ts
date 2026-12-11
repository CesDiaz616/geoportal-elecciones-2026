import { timingSafeEqual } from "node:crypto";
import { after, connection, NextResponse } from "next/server";
import { notificarCambioImpugnacion } from "@/lib/telegram";

const ESTADOS = new Set(["recibida", "en_revision", "aceptada", "rechazada"]);
const TIPOS = new Set([
  "impugnacion",
  "revision_actas",
  "recuento",
  "nulidad",
  "otra",
]);
const NIVELES = new Set(["PROVINCIA", "CANTON"]);

function coincide(recibido: string | null, esperado: string): boolean {
  if (!recibido) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Campo de una sola linea: recorta y colapsa espacios. */
function linea(valor: unknown, maximo: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim().replace(/\s+/g, " ");
  return limpio ? limpio.slice(0, maximo) : null;
}

/** Campo de varias lineas, como la respuesta publica. */
function bloque(valor: unknown, maximo: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio ? limpio.slice(0, maximo) : null;
}

function rechazo(status: number) {
  return NextResponse.json(
    { ok: false },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Recibe el aviso que envia la base con pg_net cuando se valida una
 * impugnacion. No lo llama el navegador: exige el secreto interno.
 */
export async function POST(request: Request) {
  const esperado = process.env.TELEGRAM_AVISOS_SECRET?.trim();
  if (!esperado) return rechazo(503);

  if (!coincide(request.headers.get("x-aviso-clave"), esperado)) {
    return rechazo(401);
  }

  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return rechazo(400);
  }
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
    return rechazo(400);
  }
  const datos = cuerpo as Record<string, unknown>;

  const folio = linea(datos.folio, 40);
  const dignidad = linea(datos.dignidad, 40);
  const nivel = linea(datos.nivel, 20);
  const territorio = linea(datos.territorio, 160);
  const estado = linea(datos.estado, 20);
  const tipo = linea(datos.tipo, 30);
  const fechaTexto = linea(datos.actualizado_en, 40);

  if (!folio || !dignidad || !nivel || !NIVELES.has(nivel) || !territorio) {
    return rechazo(400);
  }
  if (!estado || !ESTADOS.has(estado)) return rechazo(400);
  if (!tipo || !TIPOS.has(tipo)) return rechazo(400);

  const fecha = fechaTexto ? new Date(fechaTexto) : new Date();
  if (Number.isNaN(fecha.getTime())) return rechazo(400);

  const respuesta = bloque(datos.respuesta, 2000);
  if (typeof datos.respuesta === "string" && datos.respuesta.trim() && !respuesta) {
    return rechazo(400);
  }

  await connection();

  // El mensaje se envia despues de contestar a la base.
  after(() =>
    notificarCambioImpugnacion({
      folio,
      dignidad,
      nivel,
      territorio,
      provincia: linea(datos.provincia, 160),
      canton: linea(datos.canton, 160),
      candidato: linea(datos.candidato, 200),
      organizacion: linea(datos.organizacion, 200),
      tipo,
      estado,
      respuesta,
      actualizado_en: fecha,
    }),
  );

  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
