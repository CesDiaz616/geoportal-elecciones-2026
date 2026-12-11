"use client";

import { useMemo, useState } from "react";
import type { TerritorioTop } from "@/lib/tipos";
import { formatear, formatearPorc } from "@/lib/tipos";
import { colorOrganizacion } from "@/lib/colores";
import { Punto } from "@/components/ui";

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export default function PanelTerritorios({
  territorios,
  dignidad,
  onSeleccionar,
}: {
  territorios: TerritorioTop[];
  dignidad: number;
  onSeleccionar: (id: string) => void;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<"porcentaje" | "votos" | "nombre">("porcentaje");

  const lista = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const filtrados = q
      ? territorios.filter((t) =>
          normalizar(
            [t.territorio, t.provincia ?? "", t.canton ?? "", t.candidato ?? "", t.organizacion ?? ""].join(" "),
          ).includes(q),
        )
      : territorios;
    return [...filtrados].sort((a, b) => {
      if (orden === "nombre") return a.territorio.localeCompare(b.territorio, "es");
      if (orden === "votos") return (b.votos ?? 0) - (a.votos ?? 0);
      return (b.porc ?? 0) - (a.porc ?? 0);
    });
  }, [territorios, busqueda, orden]);

  const etiqueta =
    dignidad === 17 ? "Provincia" : dignidad === 22 ? "Parroquia" : "Cantón";

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-slate-100 p-3">
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar cantón, candidato u organización…"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-slate-400"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            {formatear.format(lista.length)} territorios
          </span>
          <select
            value={orden}
            onChange={(e) => setOrden(e.target.value as typeof orden)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 outline-none"
          >
            <option value="porcentaje">Ordenar por % del ganador</option>
            <option value="votos">Ordenar por votos</option>
            <option value="nombre">Ordenar por nombre</option>
          </select>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">{etiqueta}</th>
              <th className="px-3 py-2 font-medium">Ganador</th>
              <th className="px-3 py-2 text-right font-medium">%</th>
              <th className="px-3 py-2 text-right font-medium">Votos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lista.map((t) => (
              <tr
                key={t.id}
                onClick={() => onSeleccionar(t.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSeleccionar(t.id);
                  }
                }}
                tabIndex={0}
                className="cursor-pointer transition hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
              >
                <td className="px-3 py-2">
                  <p className="font-medium text-slate-800">{t.territorio}</p>
                  <p className="text-[11px] text-slate-500">
                    {dignidad === 17 ? t.id : t.provincia}
                  </p>
                </td>
                <td className="max-w-[10rem] px-3 py-2">
                  <span className="flex items-center gap-1.5">
                    <Punto color={colorOrganizacion(t.organizacion)} />
                    <span className="truncate text-slate-700">{t.candidato ?? "—"}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-1 pl-4 text-[10px] text-slate-500">
                    {t.organizacion}
                  </span>
                </td>
                <td className="px-3 py-2 text-right font-semibold text-slate-900 tabular-nums">
                  {formatearPorc.format(t.porc ?? 0)}%
                </td>
                <td className="px-3 py-2 text-right text-slate-600 tabular-nums">
                  {formatear.format(t.votos ?? 0)}
                </td>
              </tr>
            ))}
            {lista.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-slate-500">
                  Sin resultados para «{busqueda}».
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
