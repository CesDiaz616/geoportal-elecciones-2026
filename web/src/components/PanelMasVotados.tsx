"use client";

import { useMemo } from "react";
import type { TerritorioTop } from "@/lib/tipos";
import { formatear, formatearPorc } from "@/lib/tipos";
import { colorOrganizacion } from "@/lib/colores";
import { Barra, Punto } from "@/components/ui";

type Props = {
  territorios: TerritorioTop[];
  dignidad: number;
  onSeleccionar: (id: string) => void;
};

const TEXTOS: Record<number, { singular: string; plural: string; unidad: string }> = {
  17: { singular: "prefecto", plural: "prefectos", unidad: "provincia" },
  18: { singular: "alcalde", plural: "alcaldes", unidad: "cantón" },
  22: { singular: "presidente de junta", plural: "presidentes de junta", unidad: "parroquia" },
};

export default function PanelMasVotados({ territorios, dignidad, onSeleccionar }: Props) {
  const textos = TEXTOS[dignidad] ?? TEXTOS[18];

  const ranking = useMemo(
    () =>
      [...territorios].sort(
        (a, b) => (b.votos ?? 0) - (a.votos ?? 0) || (b.porc ?? 0) - (a.porc ?? 0),
      ),
    [territorios],
  );

  if (ranking.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-slate-500">
        Sin datos para esta dignidad.
      </div>
    );
  }

  const primero = ranking[0];
  const maximo = Math.max(1, primero.votos ?? 0);
  const color = colorOrganizacion(primero.organizacion);
  const resto = ranking.slice(1);

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <section>
        <h2 className="text-sm font-semibold text-slate-800">
          El {textos.singular} más votado
        </h2>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Entre los {formatear.format(ranking.length)} {textos.plural} con resultados.
        </p>

        <button
          type="button"
          onClick={() => onSeleccionar(primero.id)}
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-slate-300 hover:shadow"
          style={{ borderLeftWidth: 5, borderLeftColor: color }}
        >
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
              1.º más votado
            </span>
            <span className="text-right">
              <span className="block text-xl font-bold leading-tight text-slate-900 tabular-nums">
                {formatear.format(primero.votos ?? 0)}
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-500">
                votos
              </span>
            </span>
          </div>

          <p className="mt-3 text-base font-semibold leading-snug text-slate-900">
            {primero.candidato ?? "—"}
          </p>

          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-slate-600">
            <Punto color={color} />
            <span className="truncate">{primero.organizacion ?? "—"}</span>
          </p>

          <p className="mt-0.5 text-[11px] text-slate-500">
            {textos.unidad === "provincia" ? "Provincia" : textos.unidad === "parroquia" ? "Parroquia" : "Cantón"}:{" "}
            {primero.territorio}
            {primero.provincia && primero.nivel === "CANTON" ? ` · ${primero.provincia}` : ""}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                % de votos válidos
              </p>
              <p className="text-sm font-semibold text-slate-800 tabular-nums">
                {formatearPorc.format(primero.porc ?? 0)}%
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                Margen sobre el 2.º
              </p>
              <p className="text-sm font-semibold text-slate-800 tabular-nums">
                +{formatearPorc.format(primero.margen ?? 0)} pts
              </p>
            </div>
          </div>
        </button>
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800">Ranking por votos</h2>
          <span className="text-[11px] text-slate-500">
            {formatear.format(ranking.length)} {textos.plural}
          </span>
        </div>

        <ol className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {resto.map((t, i) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onSeleccionar(t.id)}
                className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-slate-50"
              >
                <span className="w-5 shrink-0 text-center text-xs font-semibold text-slate-400 tabular-nums">
                  {i + 2}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <Punto color={colorOrganizacion(t.organizacion)} />
                    <span className="truncate text-[13px] font-medium text-slate-800">
                      {t.candidato ?? "—"}
                    </span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                    <span className="truncate">{t.organizacion}</span>
                    <span className="shrink-0">· {t.territorio}</span>
                  </span>
                  <span className="mt-1 block">
                    <Barra
                      valor={((t.votos ?? 0) / maximo) * 100}
                      color={colorOrganizacion(t.organizacion)}
                      altura={4}
                    />
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[13px] font-semibold text-slate-900 tabular-nums">
                    {formatear.format(t.votos ?? 0)}
                  </span>
                  <span className="block text-[11px] text-slate-500 tabular-nums">
                    {formatearPorc.format(t.porc ?? 0)}%
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
