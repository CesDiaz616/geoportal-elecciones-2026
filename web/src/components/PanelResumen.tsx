"use client";

import type { Organizacion, Resumen, TerritorioTop } from "@/lib/tipos";
import { formatear, formatearPorc } from "@/lib/tipos";
import { colorOrganizacion } from "@/lib/colores";
import { Barra, Dato, Punto } from "@/components/ui";

type Props = {
  resumen: Resumen | null;
  territorios: TerritorioTop[];
  organizaciones: Organizacion[];
  dignidad: number;
  conPoligono: number;
  topOrden: "porcentaje" | "votos";
  onTopOrden: (o: "porcentaje" | "votos") => void;
  onSeleccionar: (id: string) => void;
};

export default function PanelResumen({
  resumen,
  territorios,
  organizaciones,
  dignidad,
  conPoligono,
  topOrden,
  onTopOrden,
  onSeleccionar,
}: Props) {
  const nombre = dignidad === 17 ? "prefectos" : dignidad === 22 ? "juntas" : "alcaldes";
  const top = [...territorios]
    .sort((a, b) =>
      topOrden === "votos" ? (b.votos ?? 0) - (a.votos ?? 0) : (b.porc ?? 0) - (a.porc ?? 0),
    )
    .slice(0, 10);

  const maxVictorias = Math.max(1, ...organizaciones.map((o) => o.victorias));
  const fuerzas = [...organizaciones]
    .sort((a, b) => b.victorias - a.victorias || b.votos - a.votos)
    .slice(0, 7);

  const sinPoligono = (resumen?.n_territorios ?? 0) - conPoligono;
  const corte = resumen?.cortes?.length
    ? (resumen.cortes[resumen.cortes.length - 1].match(/\d{1,2}:\d{2}:\d{2}/)?.[0] ?? "")
    : "";

  return (
    <div className="space-y-4 p-4">
      <div className="grid grid-cols-2 gap-2">
        <Dato
          etiqueta="Participación"
          valor={resumen?.participacion != null ? `${formatearPorc.format(resumen.participacion)}%` : "—"}
          nota={
            resumen
              ? `${formatear.format(resumen.sufragantes)} de ${formatear.format(resumen.electores)} electores`
              : undefined
          }
        />
        <Dato
          etiqueta="Actas pendientes"
          valor={resumen?.actas_pendientes != null ? formatear.format(resumen.actas_pendientes) : "—"}
          nota={
            resumen
              ? `${formatear.format(resumen.actas_validas)} válidas · ${formatear.format(resumen.actas_novedad)} con novedad`
              : undefined
          }
        />
        <Dato
          etiqueta="Organizaciones"
          valor={resumen?.n_organizaciones != null ? formatear.format(resumen.n_organizaciones) : "—"}
          nota={`con candidatos a ${nombre}`}
        />
        <Dato
          etiqueta="Territorios"
          valor={resumen?.n_territorios != null ? formatear.format(resumen.n_territorios) : "—"}
          nota={
            sinPoligono > 0
              ? `${formatear.format(conPoligono)} con polígono · ${sinPoligono} sin cartografía`
              : `${formatear.format(conPoligono)} con polígono`
          }
        />
      </div>

      {resumen ? (
        <p className="text-[11px] text-slate-500">
          {formatear.format(resumen.votos_validos)} votos válidos ·{" "}
          {formatear.format(resumen.nulos)} nulos · {formatear.format(resumen.blancos)} blancos
          {corte ? ` · corte CNE ${corte}` : ""}
        </p>
      ) : null}

      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800">
            Más votados · {dignidad === 17 ? "prefectos" : "alcaldes"}
          </h2>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => onTopOrden("porcentaje")}
              className={`rounded-md px-2 py-1 ${
                topOrden === "porcentaje"
                  ? "bg-white font-semibold text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              % votos
            </button>
            <button
              type="button"
              onClick={() => onTopOrden("votos")}
              className={`rounded-md px-2 py-1 ${
                topOrden === "votos"
                  ? "bg-white font-semibold text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              votos
            </button>
          </div>
        </div>

        <ol className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {top.map((t, i) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onSeleccionar(t.id)}
                className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-slate-50"
              >
                <span className="w-5 shrink-0 text-center text-xs font-semibold text-slate-400 tabular-nums">
                  {i + 1}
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
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[13px] font-semibold text-slate-900 tabular-nums">
                    {formatearPorc.format(t.porc ?? 0)}%
                  </span>
                  <span className="block text-[11px] text-slate-500 tabular-nums">
                    {formatear.format(t.votos ?? 0)} votos
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-800">Victoria por organización</h2>
        <ul className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
          {fuerzas.map((o) => (
            <li key={o.organizacion}>
              <div className="flex items-center gap-2 text-[12px]">
                <Punto color={colorOrganizacion(o.organizacion)} />
                <span className="min-w-0 flex-1 truncate text-slate-700">{o.organizacion}</span>
                <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
                  {o.victorias}
                </span>
              </div>
              <div className="mt-1 pl-4">
                <Barra
                  valor={(o.victorias / maxVictorias) * 100}
                  color={colorOrganizacion(o.organizacion)}
                  altura={5}
                />
              </div>
            </li>
          ))}
          {fuerzas.length === 0 ? (
            <li className="text-xs text-slate-500">Sin datos.</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}
