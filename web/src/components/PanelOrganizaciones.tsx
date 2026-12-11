"use client";

import { useMemo, useState } from "react";
import type { Organizacion } from "@/lib/tipos";
import { formatear, formatearPorc } from "@/lib/tipos";
import { colorOrganizacion } from "@/lib/colores";
import { Barra, Punto } from "@/components/ui";

export default function PanelOrganizaciones({
  organizaciones,
  dignidad,
}: {
  organizaciones: Organizacion[];
  dignidad: number;
}) {
  const [orden, setOrden] = useState<"victorias" | "votos">("victorias");
  const [busqueda, setBusqueda] = useState("");

  const lista = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtradas = q
      ? organizaciones.filter((o) => o.organizacion.toLowerCase().includes(q))
      : organizaciones;
    return [...filtradas].sort((a, b) =>
      orden === "victorias" ? b.victorias - a.victorias || b.votos - a.votos : b.votos - a.votos,
    );
  }, [organizaciones, orden, busqueda]);

  const maxVotos = lista[0]?.votos ?? 1;
  const totalVictorias = organizaciones.reduce((s, o) => s + o.victorias, 0);
  const etiqueta =
    dignidad === 17 ? "provincias" : dignidad === 22 ? "parroquias" : "cantones";

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-slate-100 p-3">
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar organización…"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-slate-400"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            {formatear.format(organizaciones.length)} organizaciones ·{" "}
            {formatear.format(totalVictorias)} {etiqueta} ganados
          </span>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setOrden("victorias")}
              className={`rounded-md px-2 py-1 ${
                orden === "victorias"
                  ? "bg-white font-semibold text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Victorias
            </button>
            <button
              type="button"
              onClick={() => setOrden("votos")}
              className={`rounded-md px-2 py-1 ${
                orden === "votos"
                  ? "bg-white font-semibold text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Votos
            </button>
          </div>
        </div>
      </div>

      <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-auto">
        {lista.map((o) => (
          <li key={o.organizacion} className="px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Punto color={colorOrganizacion(o.organizacion)} />
              <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-slate-800">
                {o.organizacion}
              </span>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 tabular-nums">
                {o.victorias} {o.victorias === 1 ? "victoria" : "victorias"}
              </span>
            </div>
            <div className="mt-1.5 pl-4">
              <Barra
                valor={(o.votos / maxVotos) * 100}
                color={colorOrganizacion(o.organizacion)}
                altura={5}
              />
              <div className="mt-1 flex justify-between text-[10px] text-slate-500 tabular-nums">
                <span>
                  {formatear.format(o.votos)} votos · {formatearPorc.format(o.peso)}%
                </span>
                <span>
                  {o.postulaciones} candidaturas · {o.segundos} segundos
                </span>
              </div>
            </div>
          </li>
        ))}
        {lista.length === 0 ? (
          <li className="px-3 py-8 text-center text-sm text-slate-500">Sin coincidencias.</li>
        ) : null}
      </ul>
    </div>
  );
}
