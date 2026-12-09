import { NextResponse, connection } from "next/server";
import { unaFila } from "@/lib/db";

const VALIDAS = new Set([17, 18, 22]);

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const dignidad = Number(params.get("dignidad") ?? "18");
  const orden = params.get("orden") === "votos" ? "votos" : "porcentaje";
  const limite = Math.min(Math.max(Number(params.get("limite") ?? "10") || 10, 1), 500);
  if (!VALIDAS.has(dignidad)) {
    return NextResponse.json({ error: "dignidad invalida" }, { status: 400 });
  }
  await connection();
  try {
    const fila = await unaFila<{ top: unknown }>(
      "select elecciones.top($1::int, $2::text, $3::int) as top",
      [dignidad, orden, limite],
    );
    return NextResponse.json(fila.top, {
      headers: {
        "Cache-Control": "public, max-age=20, s-maxage=40, stale-while-revalidate=120",
      },
    });
  } catch (error) {
    console.error("top:", error);
    return NextResponse.json({ error: "No se pudo consultar la base" }, { status: 500 });
  }
}
