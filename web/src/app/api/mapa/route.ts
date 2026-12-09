import { NextResponse, connection } from "next/server";
import { unaFila } from "@/lib/db";

const VALIDAS = new Set([17, 18, 22]);

export async function GET(request: Request) {
  const dignidad = Number(new URL(request.url).searchParams.get("dignidad") ?? "18");
  if (!VALIDAS.has(dignidad)) {
    return NextResponse.json({ error: "dignidad invalida" }, { status: 400 });
  }
  await connection();
  try {
    const fila = await unaFila<{ mapa: unknown }>(
      "select elecciones.mapa($1::int) as mapa",
      [dignidad],
    );
    return NextResponse.json(fila.mapa, {
      headers: {
        "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("mapa:", error);
    return NextResponse.json({ error: "No se pudo consultar la base" }, { status: 500 });
  }
}
