import { cookies } from "next/headers";
import { NextResponse, connection } from "next/server";
import {
  COOKIE_SESION,
  eliminarSesion,
  esConexionSegura,
  opcionesCookieSesion,
} from "@/lib/auth";

export async function POST(request: Request) {
  await connection();
  const almacen = await cookies();
  const token = almacen.get(COOKIE_SESION)?.value;
  if (token) {
    await eliminarSesion(token).catch(() => {});
  }

  const respuesta = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "private, no-store" } },
  );
  respuesta.cookies.set(
    COOKIE_SESION,
    "",
    opcionesCookieSesion(undefined, esConexionSegura(request)),
  );
  return respuesta;
}
