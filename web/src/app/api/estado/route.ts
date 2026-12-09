import { NextResponse, connection } from "next/server";
import { unaFila } from "@/lib/db";

export async function GET() {
  await connection();
  try {
    const fila = await unaFila<{ huella: string }>(
      "select elecciones.huella() as huella",
    );
    return NextResponse.json(
      { ok: true, huella: fila.huella },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("estado:", error);
    return NextResponse.json({ ok: false, error: "base no disponible" }, { status: 503 });
  }
}
