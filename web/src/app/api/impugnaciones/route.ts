import { createHash } from "node:crypto";
import { NextResponse, connection, after } from "next/server";
import { exigirDignidad } from "@/lib/auth";
import { filas, unaFila } from "@/lib/db";
import { notificarNuevaImpugnacion } from "@/lib/telegram";

const DIGNIDADES = new Map<number, { nivel: "PROVINCIA" | "CANTON"; nombre: string }>([
  [17, { nivel: "PROVINCIA", nombre: "PREFECTO" }],
  [18, { nivel: "CANTON", nombre: "ALCALDE" }],
]);

const TIPOS = new Set(["impugnacion", "revision_actas", "recuento", "nulidad", "otra"]);

type ItemPublico = {
  folio: string;
  cod_dignidad: number;
  dignidad: string;
  nivel: string;
  territorio_id: string;
  territorio: string;
  provincia: string | null;
  canton: string | null;
  candidato: string | null;
  organizacion: string | null;
  tipo: string;
  estado: string;
  respuesta: string | null;
  creado_en: string;
  actualizado_en: string;
};

type Resumen = {
  total: number;
  en_tramite: number;
  resueltas: number;
};

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function fallo(mensaje: string, status = 400) {
  return NextResponse.json(
    { error: mensaje },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const dignidad = Number(params.get("dignidad") ?? "18");
  if (!DIGNIDADES.has(dignidad)) return fallo("dignidad invalida");

  const limite = Math.min(
    Math.max(Number(params.get("limite") ?? "50") || 50, 1),
    100,
  );

  await connection();
  const acceso = await exigirDignidad(dignidad);
  if ("error" in acceso) return acceso.error;

  try {
    const [items, resumen] = await Promise.all([
      filas<ItemPublico>(
        `select folio, cod_dignidad, dignidad, nivel, territorio_id, territorio,
                provincia, canton, candidato, organizacion, tipo, estado,
                respuesta, creado_en, actualizado_en
           from elecciones.impugnaciones
          where cod_dignidad = $1
          order by creado_en desc
          limit $2`,
        [dignidad, limite],
      ),
      unaFila<Resumen>(
        `select count(*)::int as total,
                count(*) filter (where estado in ('recibida', 'en_revision'))::int as en_tramite,
                count(*) filter (where estado in ('aceptada', 'rechazada'))::int as resueltas
           from elecciones.impugnaciones
          where cod_dignidad = $1`,
        [dignidad],
      ),
    ]);

    return NextResponse.json(
      { resumen, items },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("impugnaciones GET:", error);
    return fallo("No se pudieron consultar las impugnaciones", 500);
  }
}

export async function POST(request: Request) {
  const origen = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origen && host) {
    try {
      if (new URL(origen).host !== host) return fallo("Origen no permitido", 403);
    } catch {
      return fallo("Origen no permitido", 403);
    }
  }

  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return fallo("Cuerpo invalido");
  }
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
    return fallo("Cuerpo invalido");
  }
  const datos = cuerpo as Record<string, unknown>;

  // Campo trampa: los formularios reales lo dejan vacio.
  if (texto(datos.sitio_web)) return fallo("Solicitud invalida");
  if (datos.acepta !== true) return fallo("Debes aceptar la declaracion");

  const codDignidad = Number(datos.dignidad);
  const dignidad = DIGNIDADES.get(codDignidad);
  if (!dignidad) return fallo("Solo se aceptan prefectos y alcaldes");

  const territorioId = texto(datos.territorio_id);
  const tipo = texto(datos.tipo);
  const motivo = texto(datos.motivo);
  const nombre = texto(datos.nombre);
  const contacto = texto(datos.contacto);
  const candidato = texto(datos.candidato);
  const organizacion = texto(datos.organizacion);

  if (!territorioId || territorioId.length > 40) {
    return fallo("Selecciona un territorio valido");
  }
  if (!TIPOS.has(tipo)) return fallo("Selecciona un tipo de solicitud");
  if (motivo.length < 20 || motivo.length > 2000) {
    return fallo("El detalle debe tener entre 20 y 2000 caracteres");
  }
  if (nombre.length < 3 || nombre.length > 120) {
    return fallo("El nombre debe tener entre 3 y 120 caracteres");
  }
  if (contacto && (contacto.length < 3 || contacto.length > 160)) {
    return fallo("El contacto debe tener entre 3 y 160 caracteres");
  }
  if (candidato.length > 200 || organizacion.length > 200) {
    return fallo("El candidato u organizacion no puede superar 200 caracteres");
  }

  await connection();
  const acceso = await exigirDignidad(codDignidad);
  if ("error" in acceso) return acceso.error;

  try {
    const territorio = await unaFila<{
      territorio: string;
      provincia: string | null;
      canton: string | null;
    }>(
      `select territorio, provincia, canton
         from elecciones.territorios
        where id = $1 and cod_dignidad = $2 and nivel = $3
        limit 1`,
      [territorioId, codDignidad, dignidad.nivel],
    );
    if (!territorio) return fallo("El territorio no corresponde a la dignidad");

    let origenHash: string | null = null;
    if (process.env.NODE_ENV === "production") {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
      if (ip) {
        const sal = process.env.IMPUGNACIONES_SALT ?? "geoportal-elecciones-2026";
        origenHash = createHash("sha256").update(`${sal}|${ip}`).digest("hex");
        const conteo = await unaFila<{ recientes: number; hoy: number }>(
          `select count(*) filter (where creado_en > now() - interval '10 minutes')::int as recientes,
                  count(*) filter (where creado_en > now() - interval '1 day')::int as hoy
             from elecciones.impugnaciones
            where origen_hash = $1`,
          [origenHash],
        );
        if (conteo.recientes >= 3 || conteo.hoy >= 10) {
          return fallo(
            "Se recibieron varios envios desde esta conexion. Intenta mas tarde.",
            429,
          );
        }
      }
    }

    const creada = await unaFila<{
      folio: string;
      estado: string;
      creado_en: string;
    }>(
      `insert into elecciones.impugnaciones
         (cod_dignidad, dignidad, nivel, territorio_id, territorio, provincia,
          canton, candidato, organizacion, tipo, motivo, nombre, contacto, origen_hash)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       returning folio, estado, creado_en`,
      [
        codDignidad,
        dignidad.nombre,
        dignidad.nivel,
        territorioId,
        territorio.territorio,
        territorio.provincia || null,
        territorio.canton || null,
        candidato || null,
        organizacion || null,
        tipo,
        motivo,
        nombre,
        contacto || null,
        origenHash,
      ],
    );

    // El aviso de Telegram se envia despues de responder al formulario.
    after(() =>
      notificarNuevaImpugnacion({
        folio: creada.folio,
        dignidad: dignidad.nombre,
        nivel: dignidad.nivel,
        territorio: territorio.territorio,
        provincia: territorio.provincia || null,
        canton: territorio.canton || null,
        candidato: candidato || null,
        organizacion: organizacion || null,
        tipo,
        creado_en: creada.creado_en,
      }),
    );

    return NextResponse.json(
      { ok: true, ...creada },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("impugnaciones POST:", error);
    return fallo("No se pudo registrar la impugnacion", 500);
  }
}
