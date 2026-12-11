"use client";

import { useState } from "react";
import Geoportal from "@/components/Geoportal";
import Login from "@/components/Login";
import type { UsuarioSesion } from "@/lib/tipos";

export default function PortalAcceso({
  usuarioInicial,
}: {
  usuarioInicial: UsuarioSesion | null;
}) {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(usuarioInicial);

  if (!usuario) {
    return <Login onAutenticado={setUsuario} />;
  }

  return (
    <Geoportal
      key={usuario.id}
      usuario={usuario}
      onUsuarioActualizado={setUsuario}
      onSalir={() => setUsuario(null)}
    />
  );
}
