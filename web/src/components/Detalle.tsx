"use client";

import type { DetalleTerritorio } from "@/lib/tipos";
import { formatear, formatearPorc } from "@/lib/tipos";
import { colorOrganizacion } from "@/lib/colores";
import { Barra, Punto } from "@/components/ui";

export default function Detalle({
  detalle,
  cargando,
  error,
  onCerrar,
  onImpugnar,
}: {
  detalle: DetalleTerritorio | null;
  cargando: boolean;
  error: string | null;
  onCerrar: () => void;
  onImpugnar?: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-slate-100 bg-white/95 px-3 py-2 backdrop-blur">
        <button
          type="button"
          onClick={onCerrar}
          className="rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100"
        >
          ← Volver
        </button>
        <span className="min-w-0 flex-1 truncate text-xs text-slate-500">
          {detalle?.territorio.territorio ?? "Territorio"}
        </span>
        {onImpugnar ? (
          <button
            type="button"
            onClick={onImpugnar}
            className="shrink-0 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
          >
            Impugnar
          </button>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-4">
        {cargando ? (
          <div className="space-y-3">
            <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-40 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        ) : !detalle ? (
          <p className="text-sm text-slate-500">Sin datos.</p>
        ) : (
          <DetalleContenido detalle={detalle} />
        )}
      </div>
    </div>
  );
}

function DetalleContenido({ detalle }: { detalle: DetalleTerritorio }) {
  const t = detalle.territorio;
  const ganador = detalle.candidatos[0];
  const total = t.votos_validos ?? detalle.candidatos.reduce((s, c) => s + c.votos, 0);

  return (
    <div className="space-y-4">
      <header>
        <h2 className="text-xl font-semibold leading-tight text-slate-900">{t.territorio}</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          {t.nivel === "PROVINCIA"
            ? "Provincia"
            : t.nivel === "PARROQUIA"
              ? `Parroquia${t.canton ? ` · ${t.canton}` : ""}`
              : `Cantón${t.provincia ? ` · ${t.provincia}` : ""}`}
          {t.corte_cne ? ` · corte CNE ${t.corte_cne}` : ""}
        </p>
      </header>

      {ganador ? (
        <div
          className="rounded-xl border p-3"
          style={{
            borderColor: colorOrganizacion(ganador.organizacion),
            borderLeftWidth: 4,
            backgroundColor: "#f8fafc",
          }}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Ganador
          </p>
          <p className="mt-1 text-base font-semibold leading-tight text-slate-900">
            {ganador.candidato ?? "—"}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
            <Punto color={colorOrganizacion(ganador.organizacion)} />
            {ganador.organizacion}
          </p>
          <p className="mt-2 text-sm font-semibold text-slate-900 tabular-nums">
            {formatearPorc.format(ganador.porcentaje ?? 0)}% ·{" "}
            <span className="font-normal text-slate-600">
              {formatear.format(ganador.votos)} votos
            </span>
          </p>
        </div>
      ) : null}

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Resultados ({detalle.candidatos.length} opciones)
        </h3>
        <ul className="space-y-2.5">
          {detalle.candidatos.map((c) => (
            <li key={`${c.puesto}-${c.organizacion}`}>
              <div className="flex items-baseline justify-between gap-2 text-[12px]">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="w-4 shrink-0 text-right text-[10px] text-slate-400 tabular-nums">
                    {c.puesto}
                  </span>
                  <span className="truncate font-medium text-slate-800">
                    {c.candidato ?? c.organizacion ?? "—"}
                  </span>
                </span>
                <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
                  {formatearPorc.format(c.porcentaje ?? 0)}%
                </span>
              </div>
              <div className="mt-1 pl-5">
                <Barra
                  valor={c.porcentaje ?? 0}
                  color={colorOrganizacion(c.organizacion)}
                  altura={5}
                />
                <div className="mt-0.5 flex justify-between gap-2 text-[10px] text-slate-500">
                  <span className="truncate">{c.organizacion}</span>
                  <span className="shrink-0 tabular-nums">{formatear.format(c.votos)} votos</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Totales del territorio
        </h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-[12px]">
          <Fila etiqueta="Votos válidos" valor={total} />
          <Fila etiqueta="Nulos" valor={t.nulos} />
          <Fila etiqueta="Blancos" valor={t.blancos} />
          <Fila etiqueta="Sufragantes" valor={t.sufragantes} />
          <Fila etiqueta="Electores" valor={t.electores} />
          <Fila
            etiqueta="Participación"
            valor={t.participacion != null ? `${formatearPorc.format(t.participacion)}%` : null}
          />
          <Fila etiqueta="Actas válidas" valor={t.actas_validas} />
          <Fila etiqueta="Actas con novedad" valor={t.actas_novedad} />
          <Fila etiqueta="Actas pendientes" valor={t.actas_pendientes} />
        </dl>
      </section>
    </div>
  );
}

function Fila({ etiqueta, valor }: { etiqueta: string; valor: number | string | null }) {
  return (
    <>
      <dt className="text-slate-500">{etiqueta}</dt>
      <dd className="text-right font-medium text-slate-800 tabular-nums">
        {valor === null || valor === undefined
          ? "—"
          : typeof valor === "number"
            ? formatear.format(valor)
            : valor}
      </dd>
    </>
  );
}
