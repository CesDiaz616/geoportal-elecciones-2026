import "server-only";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { pool, unaFila } from "@/lib/db";
import type { Dignidad, RolUsuario, UsuarioSesion } from "@/lib/tipos";

export const COOKIE_SESION = "gp_sesion";
export const DURACION_SESION_SEG = 60 * 60 * 24 * 7;

const DIGNIDADES_VALIDAS = new Set<Dignidad>([17, 18, 22]);

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Genera un hash scrypt compatible con Python hashlib.scrypt (N=16384, r=8, p=1). */
export function cifrarClave(clave: string): string {
  const salt = randomBytes(16);
  const derivado = scryptSync(clave, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("hex")}$${derivado.toString("hex")}`;
}

export function verificarClave(clave: string, hashGuardado: string): boolean {
  const partes = hashGuardado.split("$");
  if (partes.length !== 3 || partes[0] !== "scrypt") return false;
  try {
    const salt = Buffer.from(partes[1], "hex");
    const esperado = Buffer.from(partes[2], "hex");
    if (salt.length === 0 || esperado.length === 0) return false;
    const actual = scryptSync(clave, salt, esperado.length, {
      N: 16384,
      r: 8,
      p: 1,
    });
    return actual.length === esperado.length && timingSafeEqual(actual, esperado);
  } catch {
    return false;
  }
}

export function normalizarDignidades(lista: unknown): Dignidad[] {
  if (!Array.isArray(lista)) return [];
  const salida: Dignidad[] = [];
  for (const item of lista) {
    const num = Number(item) as Dignidad;
    if (DIGNIDADES_VALIDAS.has(num) && !salida.includes(num)) {
      salida.push(num);
    }
  }
  return salida;
}

export function esConexionSegura(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return request.url.startsWith("https://");
}

export function opcionesCookieSesion(expiraEn?: Date, segura = true) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: segura,
    path: "/",
    ...(expiraEn ? { expires: expiraEn } : { maxAge: 0 }),
  };
}

export async function crearSesion(
  usuarioId: string,
): Promise<{ token: string; expiraEn: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiraEn = new Date(Date.now() + DURACION_SESION_SEG * 1000);

  await pool.query(
    `insert into elecciones.sesiones (token_hash, usuario_id, expira_en)
     values ($1, $2, $3)`,
    [hashToken(token), usuarioId, expiraEn.toISOString()],
  );

  // Limpieza oportunista de sesiones expiradas.
  await pool.query("delete from elecciones.sesiones where expira_en <= now()").catch(() => {});

  return { token, expiraEn };
}

export async function eliminarSesion(token: string): Promise<void> {
  if (!token) return;
  await pool.query("delete from elecciones.sesiones where token_hash = $1", [
    hashToken(token),
  ]);
}

type FilaUsuarioSesion = {
  id: string;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  dignidades: number[];
};

export async function obtenerUsuarioPorToken(
  token: string,
): Promise<UsuarioSesion | null> {
  if (!token || token.length > 200) return null;
  const fila = await unaFila<FilaUsuarioSesion | undefined>(
    `select u.id, u.usuario, u.nombre, u.rol, u.dignidades
       from elecciones.sesiones s
       join elecciones.usuarios u on u.id = s.usuario_id
      where s.token_hash = $1
        and s.expira_en > now()
        and u.activo = true
      limit 1`,
    [hashToken(token)],
  );
  if (!fila) return null;

  return {
    id: fila.id,
    usuario: fila.usuario,
    nombre: fila.nombre,
    rol: fila.rol,
    dignidades: normalizarDignidades(fila.dignidades),
  };
}

export async function obtenerUsuarioActual(): Promise<UsuarioSesion | null> {
  const almacen = await cookies();
  const token = almacen.get(COOKIE_SESION)?.value;
  if (!token) return null;
  return obtenerUsuarioPorToken(token);
}

/**
 * Verifica que haya sesion activa y que el usuario tenga permiso de lectura
 * sobre la dignidad solicitada. Aplica en el servidor para todas las API.
 */
export async function exigirDignidad(
  dignidad: number,
): Promise<{ usuario: UsuarioSesion } | { error: NextResponse }> {
  if (!DIGNIDADES_VALIDAS.has(dignidad as Dignidad)) {
    return {
      error: NextResponse.json(
        { error: "dignidad invalida" },
        { status: 400, headers: { "Cache-Control": "private, no-store" } },
      ),
    };
  }

  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    return {
      error: NextResponse.json(
        { error: "Sesión requerida" },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      ),
    };
  }

  if (!usuario.dignidades.includes(dignidad as Dignidad)) {
    return {
      error: NextResponse.json(
        { error: "Sin permiso para consultar esta dignidad" },
        { status: 403, headers: { "Cache-Control": "private, no-store" } },
      ),
    };
  }

  return { usuario };
}
