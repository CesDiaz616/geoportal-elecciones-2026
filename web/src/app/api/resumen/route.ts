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
    const fila = await unaFila<{ resumen: unknown }>(
      "select elecciones.resumen($1::int) as resumen",
      [dignidad],
    );
    return NextResponse.json(fila.resumen, {
      headers: {
        "Cache-Control": "public, max-age=20, s-maxage=40, stale-while-revalidate=120",
      },
    });
  } catch (error) {
    console.error("resumen:", error);
    return NextResponse.json({ error: "No se pudo consultar la base" }, { status: 500 });
  }
}
