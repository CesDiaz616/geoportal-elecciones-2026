import { createHash } from "node:crypto";
import { NextResponse, connection } from "next/server";
import {
  COOKIE_SESION,
  crearSesion,
  esConexionSegura,
  normalizarDignidades,
  opcionesCookieSesion,
  verificarClave,
} from "@/lib/auth";
import { pool, unaFila } from "@/lib/db";
import type { RolUsuario } from "@/lib/tipos";

const PATRON_USUARIO = /^[a-z0-9_.-]{3,40}$/;
const MAX_INTENTOS = 5;
const DUMMY_HASH =
  "scrypt$00000000000000000000000000000000$000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";

function fallo(mensaje: string, status = 400) {
  return NextResponse.json(
    { error: mensaje },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

function claveIntento(request: Request, usuario: string): string {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return createHash("sha256").update(`${ip}|${usuario}`).digest("hex");
}

type FilaUsuarioDB = {
  id: string;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  dignidades: number[];
  clave_hash: string;
  activo: boolean;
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
  const usuario = typeof datos.usuario === "string" ? datos.usuario.trim().toLowerCase() : "";
  const clave = typeof datos.clave === "string" ? datos.clave : "";

  if (!PATRON_USUARIO.test(usuario) || !clave || clave.length > 200) {
    return fallo("Usuario o contraseña incorrectos", 401);
  }

  await connection();
  const llave = claveIntento(request, usuario);

  try {
    const bloqueo = await unaFila<{ bloqueado: boolean } | undefined>(
      `select bloqueado_hasta > now() as bloqueado
         from elecciones.login_intentos
        where clave = $1`,
      [llave],
    );
    if (bloqueo?.bloqueado) {
      return fallo("Demasiados intentos fallidos. Espera 10 minutos.", 429);
    }

    const fila = await unaFila<FilaUsuarioDB | undefined>(
      `select id, usuario, nombre, rol, dignidades, clave_hash, activo
         from elecciones.usuarios
        where usuario = $1
        limit 1`,
      [usuario],
    );

    const valida = fila
      ? verificarClave(clave, fila.clave_hash)
      : (verificarClave(clave, DUMMY_HASH), false);

    if (!fila || !fila.activo || !valida) {
      await pool.query(
        `insert into elecciones.login_intentos (clave, intentos, bloqueado_hasta, actualizado_en)
         values ($1, 1, null, now())
         on conflict (clave) do update
            set intentos = case
                  when elecciones.login_intentos.actualizado_en < now() - interval '15 minutes' then 1
                  else elecciones.login_intentos.intentos + 1
                end,
                bloqueado_hasta = case
                  when (case
                    when elecciones.login_intentos.actualizado_en < now() - interval '15 minutes' then 1
                    else elecciones.login_intentos.intentos + 1
                  end) >= $2
                  then now() + interval '10 minutes'
                  else null
                end,
                actualizado_en = now()`,
        [llave, MAX_INTENTOS],
      );
      return fallo("Usuario o contraseña incorrectos", 401);
    }

    await pool.query("delete from elecciones.login_intentos where clave = $1", [llave]);

    const dignidades = normalizarDignidades(fila.dignidades);
    if (dignidades.length === 0) {
      return fallo("La cuenta no tiene dignidades asignadas", 403);
    }

    const { token, expiraEn } = await crearSesion(fila.id);
    const respuesta = NextResponse.json(
      {
        ok: true,
        usuario: {
          id: fila.id,
          usuario: fila.usuario,
          nombre: fila.nombre,
          rol: fila.rol,
          dignidades,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
    respuesta.cookies.set(
      COOKIE_SESION,
      token,
      opcionesCookieSesion(expiraEn, esConexionSegura(request)),
    );
    return respuesta;
  } catch (error) {
    console.error("auth login:", error);
    return fallo("No se pudo iniciar sesión", 500);
  }
}
