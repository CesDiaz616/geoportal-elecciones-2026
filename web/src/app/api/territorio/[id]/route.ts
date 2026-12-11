import { NextResponse, connection } from "next/server";
import { exigirDignidad } from "@/lib/auth";
import { unaFila } from "@/lib/db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const dignidad = Number(new URL(request.url).searchParams.get("dignidad") ?? "18");
  await connection();
  const acceso = await exigirDignidad(dignidad);
  if ("error" in acceso) return acceso.error;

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
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("detalle:", error);
    return NextResponse.json({ error: "No se pudo consultar la base" }, { status: 500 });
  }
}
