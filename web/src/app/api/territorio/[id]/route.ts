import { NextResponse, connection } from "next/server";
import { unaFila } from "@/lib/db";

const VALIDAS = new Set([17, 18, 22]);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const dignidad = Number(new URL(request.url).searchParams.get("dignidad") ?? "18");
  if (!VALIDAS.has(dignidad)) {
    return NextResponse.json({ error: "dignidad invalida" }, { status: 400 });
  }
  await connection();
  try {
    const fila = await unaFila<{ detalle: unknown }>(
      "select elecciones.detalle($1::text, $2::int) as detalle",
      [id, dignidad],
    );
    if (!fila.detalle) {
      return NextResponse.json({ error: "territorio no encontrado" }, { status: 404 });
    }
    return NextResponse.json(fila.detalle, {
      headers: {
        "Cache-Control": "public, max-age=20, s-maxage=40, stale-while-revalidate=120",
      },
    });
  } catch (error) {
    console.error("detalle:", error);
    return NextResponse.json({ error: "No se pudo consultar la base" }, { status: 500 });
  }
}
