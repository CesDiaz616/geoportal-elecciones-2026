import { NextResponse, connection } from "next/server";
import { exigirDignidad } from "@/lib/auth";
import { unaFila } from "@/lib/db";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const dignidad = Number(params.get("dignidad") ?? "18");
  const orden = params.get("orden") === "votos" ? "votos" : "porcentaje";
  const limite = Math.min(Math.max(Number(params.get("limite") ?? "10") || 10, 1), 500);
  await connection();
  const acceso = await exigirDignidad(dignidad);
  if ("error" in acceso) return acceso.error;

  try {
    const fila = await unaFila<{ top: unknown }>(
      "select elecciones.top($1::int, $2::text, $3::int) as top",
      [dignidad, orden, limite],
    );
    return NextResponse.json(fila.top, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("top:", error);
    return NextResponse.json({ error: "No se pudo consultar la base" }, { status: 500 });
  }
}
