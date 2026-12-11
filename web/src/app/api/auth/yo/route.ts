import { NextResponse, connection } from "next/server";
import { obtenerUsuarioActual } from "@/lib/auth";

export async function GET() {
  await connection();
  const usuario = await obtenerUsuarioActual();
  if (!usuario) {
    return NextResponse.json(
      { error: "Sesión requerida" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  return NextResponse.json(
    { usuario },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
