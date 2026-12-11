import { NextResponse, connection } from "next/server";
import { exigirDignidad } from "@/lib/auth";
import { unaFila } from "@/lib/db";

export async function GET(request: Request) {
  const dignidad = Number(new URL(request.url).searchParams.get("dignidad") ?? "18");
  await connection();
  const acceso = await exigirDignidad(dignidad);
  if ("error" in acceso) return acceso.error;

  try {
    const fila = await unaFila<{ organizaciones: unknown }>(
      "select elecciones.organizaciones($1::int) as organizaciones",
      [dignidad],
    );
    return NextResponse.json(fila.organizaciones, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("organizaciones:", error);
    return NextResponse.json({ error: "No se pudo consultar la base" }, { status: 500 });
  }
}
