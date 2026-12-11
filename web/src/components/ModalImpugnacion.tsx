"use client";

import { useEffect, useRef } from "react";
import FormularioImpugnacion from "@/components/FormularioImpugnacion";
import type { TerritorioTop } from "@/lib/tipos";

type Props = {
  abierto: boolean;
  dignidad: number;
  territorios: TerritorioTop[];
  territorioId: string | null;
  onCerrar: () => void;
  onRegistrado?: (folio: string) => void;
};

export default function ModalImpugnacion({
  abierto,
  dignidad,
  territorios,
  territorioId,
  onCerrar,
  onRegistrado,
}: Props) {
  const dialogo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;

    const alEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", alEscape);

    // Evita que el fondo se desplace mientras la ventana está abierta.
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogo.current?.focus();

    return () => {
      window.removeEventListener("keydown", alEscape);
      document.body.style.overflow = overflowPrevio;
    };
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  const territorio = territorioId
    ? territorios.find((t) => t.id === territorioId)
    : undefined;
  const nombre = territorio?.territorio ?? "el territorio";

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-slate-900/45 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
      role="presentation"
    >
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-impugnacion-titulo"
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl outline-none sm:rounded-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0">
            <h2
              id="modal-impugnacion-titulo"
              className="text-sm font-semibold text-slate-900"
            >
              Registrar impugnación · {nombre}
            </h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
              Solo para prefectos y alcaldes. Registra una observación sobre los
              resultados de este territorio.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar ventana"
            className="shrink-0 rounded-lg px-2 py-1 text-lg leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <FormularioImpugnacion
            key={territorioId ?? "modal"}
            dignidad={dignidad}
            territorios={territorios}
            territorioInicial={territorioId ?? undefined}
            onRegistrado={onRegistrado}
            onCerrarExito={onCerrar}
          />
        </div>
      </div>
    </div>
  );
}
