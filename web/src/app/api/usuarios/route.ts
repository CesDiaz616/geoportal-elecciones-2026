import { NextResponse, connection } from "next/server";
import { normalizarDignidades, obtenerUsuarioActual } from "@/lib/auth";
import { filas, pool, unaFila } from "@/lib/db";
import type { UsuarioResumen } from "@/lib/tipos";

const PATRON_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errorJson(mensaje: string, status: number) {
  return NextResponse.json(
    { error: mensaje },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function GET() {
  await connection();
  const actual = await obtenerUsuarioActual();
  if (!actual) return errorJson("Sesión requerida", 401);
  if (actual.rol !== "admin") return errorJson("Permiso denegado", 403);

  try {
    const lista = await filas<UsuarioResumen>(
      `select id, usuario, nombre, rol, dignidades, activo, creado_en
         from elecciones.usuarios
        order by case when rol = 'admin' then 0 else 1 end, usuario asc`,
    );
    return NextResponse.json(
      {
        usuarios: lista.map((u) => ({
          ...u,
          dignidades: normalizarDignidades(u.dignidades),
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("usuarios GET:", error);
    return errorJson("No se pudieron consultar los usuarios", 500);
  }
}

export async function PATCH(request: Request) {
  await connection();
  const actual = await obtenerUsuarioActual();
  if (!actual) return errorJson("Sesión requerida", 401);
  if (actual.rol !== "admin") return errorJson("Permiso denegado", 403);

  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return errorJson("Cuerpo invalido", 400);
  }
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
    return errorJson("Cuerpo invalido", 400);
  }
  const datos = cuerpo as Record<string, unknown>;
  const id = typeof datos.id === "string" ? datos.id.trim() : "";
  if (!PATRON_UUID.test(id)) return errorJson("Usuario inválido", 400);

  const dignidades = normalizarDignidades(datos.dignidades);
  if (dignidades.length === 0) {
    return errorJson("El usuario debe tener al menos una dignidad", 400);
  }

  const activo = typeof datos.activo === "boolean" ? datos.activo : true;
  if (id === actual.id && !activo) {
    return errorJson("No puedes desactivar tu propia cuenta", 400);
  }

  try {
    const actualizado = await unaFila<UsuarioResumen | undefined>(
      `update elecciones.usuarios
          set dignidades = $2::smallint[],
              activo = $3
        where id = $1
        returning id, usuario, nombre, rol, dignidades, activo, creado_en`,
      [id, dignidades, activo],
    );
    if (!actualizado) return errorJson("Usuario no encontrado", 404);

    if (!activo) {
      await pool.query("delete from elecciones.sesiones where usuario_id = $1", [id]);
    }

    return NextResponse.json(
      {
        usuario: {
          ...actualizado,
          dignidades: normalizarDignidades(actualizado.dignidades),
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("usuarios PATCH:", error);
    return errorJson("No se pudo actualizar el usuario", 500);
  }
}
