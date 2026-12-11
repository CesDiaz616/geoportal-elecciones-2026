import { Suspense } from "react";
import { connection } from "next/server";
import PortalAcceso from "@/components/PortalAcceso";
import { obtenerUsuarioActual } from "@/lib/auth";

async function Contenido() {
  await connection();
  const usuario = await obtenerUsuarioActual();
  return <PortalAcceso usuarioInicial={usuario} />;
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-slate-100 text-sm text-slate-500">
          Cargando…
        </div>
      }
    >
      <Contenido />
    </Suspense>
  );
}
