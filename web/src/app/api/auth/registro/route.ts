import { createHash } from "node:crypto";
import { NextResponse, connection } from "next/server";
import {
  COOKIE_SESION,
  cifrarClave,
  crearSesion,
  esConexionSegura,
  normalizarDignidades,
  opcionesCookieSesion,
} from "@/lib/auth";
import { pool, unaFila } from "@/lib/db";
import type { Dignidad, RolUsuario } from "@/lib/tipos";

const PATRON_USUARIO = /^[a-z0-9_.-]{3,40}$/;
const DIGNIDAD_REGISTRO: Dignidad[] = [18];
const MAX_REGISTROS_VENTANA = 5;

function fallo(mensaje: string, status = 400) {
  return NextResponse.json(
    { error: mensaje },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

function claveRegistro(request: Request): string {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return createHash("sha256").update(`registro|${ip}`).digest("hex");
}

type FilaUsuarioCreado = {
  id: string;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  dignidades: number[];
};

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
  const usuario =
    typeof datos.usuario === "string" ? datos.usuario.trim().toLowerCase() : "";
  const nombre =
    typeof datos.nombre === "string"
      ? datos.nombre.trim().replace(/\s+/g, " ")
      : "";
  const clave = typeof datos.clave === "string" ? datos.clave : "";

  if (!PATRON_USUARIO.test(usuario)) {
    return fallo(
      "El usuario debe tener entre 3 y 40 caracteres (letras minúsculas, números, ., _ o -).",
    );
  }
  if (nombre.length < 2 || nombre.length > 120) {
    return fallo("El nombre debe tener entre 2 y 120 caracteres.");
  }
  if (clave.length < 8 || clave.length > 200) {
    return fallo("La contraseña debe tener entre 8 y 200 caracteres.");
  }

  await connection();
  const llave = claveRegistro(request);

  try {
    if (process.env.NODE_ENV === "production") {
      const estado = await unaFila<{ recientes: number } | undefined>(
        `select case
                  when actualizado_en > now() - interval '15 minutes' then intentos
                  else 0
                end as recientes
           from elecciones.login_intentos
          where clave = $1`,
        [llave],
      );
      if ((estado?.recientes ?? 0) >= MAX_REGISTROS_VENTANA) {
        return fallo(
          "Se realizaron varios registros desde esta conexión. Intenta más tarde.",
          429,
        );
      }
    }

    const claveHash = cifrarClave(clave);

    // El rol y las dignidades se fijan siempre en el servidor: solo Alcaldes (18).
    const creado = await unaFila<FilaUsuarioCreado>(
      `insert into elecciones.usuarios
         (usuario, nombre, rol, dignidades, clave_hash, activo)
       values ($1, $2, 'consulta', $3::smallint[], $4, true)
       returning id, usuario, nombre, rol, dignidades`,
      [usuario, nombre, DIGNIDAD_REGISTRO, claveHash],
    );

    if (process.env.NODE_ENV === "production") {
      await pool
        .query(
          `insert into elecciones.login_intentos (clave, intentos, bloqueado_hasta, actualizado_en)
           values ($1, 1, null, now())
           on conflict (clave) do update
              set intentos = case
                    when elecciones.login_intentos.actualizado_en < now() - interval '15 minutes' then 1
                    else elecciones.login_intentos.intentos + 1
                  end,
                  actualizado_en = now()`,
          [llave],
        )
        .catch(() => {});
    }

    const { token, expiraEn } = await crearSesion(creado.id);
    const respuesta = NextResponse.json(
      {
        ok: true,
        usuario: {
          id: creado.id,
          usuario: creado.usuario,
          nombre: creado.nombre,
          rol: creado.rol,
          dignidades: normalizarDignidades(creado.dignidades),
        },
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
    respuesta.cookies.set(
      COOKIE_SESION,
      token,
      opcionesCookieSesion(expiraEn, esConexionSegura(request)),
    );
    return respuesta;
  } catch (error) {
    const pgError = error as { code?: string };
    if (pgError?.code === "23505") {
      return fallo("Ese nombre de usuario ya está en uso.", 409);
    }
    console.error("auth registro:", error);
    return fallo("No se pudo crear la cuenta.", 500);
  }
}
