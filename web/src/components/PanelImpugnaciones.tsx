"use client";

import { useEffect, useState } from "react";
import FormularioImpugnacion, { TIPOS } from "@/components/FormularioImpugnacion";
import type {
  EstadoImpugnacion,
  Impugnacion,
  RespuestaImpugnaciones,
  ResumenImpugnaciones,
  TerritorioTop,
} from "@/lib/tipos";

type Props = {
  dignidad: number;
  territorios: TerritorioTop[];
  onSeleccionar: (id: string) => void;
};

const ESTADOS: Record<EstadoImpugnacion, { texto: string; clase: string }> = {
  recibida: { texto: "Recibida", clase: "bg-sky-100 text-sky-800" },
  en_revision: { texto: "En revisión", clase: "bg-amber-100 text-amber-800" },
  aceptada: { texto: "Aceptada", clase: "bg-emerald-100 text-emerald-800" },
  rechazada: { texto: "Rechazada", clase: "bg-rose-100 text-rose-800" },
};

const FECHA = new Intl.DateTimeFormat("es-EC", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function fecha(valor: string) {
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? "—" : FECHA.format(d);
}

function tipoTexto(tipo: string) {
  return TIPOS.find((t) => t.valor === tipo)?.texto ?? tipo;
}

export default function PanelImpugnaciones({
  dignidad,
  territorios,
  onSeleccionar,
}: Props) {
  const [items, setItems] = useState<Impugnacion[]>([]);
  const [resumen, setResumen] = useState<ResumenImpugnaciones | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);
  const [mostrarForm, setMostrarForm] = useState(true);

  // Lista y totales de la dignidad activa.
  useEffect(() => {
    const ctrl = new AbortController();

    (async () => {
      try {
        const respuesta = await fetch(
          `/api/impugnaciones?dignidad=${dignidad}&limite=50`,
          { signal: ctrl.signal },
        );
        if (!respuesta.ok) throw new Error("sin respuesta");
        const datos: RespuestaImpugnaciones = await respuesta.json();
        if (ctrl.signal.aborted) return;
        setItems(datos.items);
        setResumen(datos.resumen);
        setErrorLista(null);
      } catch (e) {
        if (ctrl.signal.aborted) return;
        console.error(e);
        setErrorLista("No se pudieron cargar las impugnaciones.");
      } finally {
        if (!ctrl.signal.aborted) setCargando(false);
      }
    })();

    return () => ctrl.abort();
  }, [dignidad, recarga]);

  const tarjetas = [
    { texto: "Recibidas", valor: resumen?.total ?? 0 },
    { texto: "En trámite", valor: resumen?.en_tramite ?? 0 },
    { texto: "Resueltas", valor: resumen?.resueltas ?? 0 },
  ];

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              Validación e impugnaciones
            </h2>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Solo para prefectos y alcaldes. Registra una observación sobre los
              resultados y consulta el estado de las solicitudes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMostrarForm((v) => !v)}
            className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
          >
            {mostrarForm ? "Ocultar" : "Registrar"}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {tarjetas.map((t) => (
            <div
              key={t.texto}
              className="rounded-xl border border-slate-100 bg-slate-50 px-2 py-2 text-center"
            >
              <p className="text-lg font-semibold leading-none text-slate-900 tabular-nums">
                {t.valor}
              </p>
              <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                {t.texto}
              </p>
            </div>
          ))}
        </div>
      </section>

      {mostrarForm ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <FormularioImpugnacion
            dignidad={dignidad}
            territorios={territorios}
            onRegistrado={() => {
              setCargando(true);
              setRecarga((n) => n + 1);
            }}
          />
        </div>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
          <h2 className="text-sm font-semibold text-slate-800">Registros recientes</h2>
          <span className="text-[10px] text-slate-400">Últimos 50</span>
        </div>

        {cargando ? (
          <p className="px-3 py-4 text-[12px] text-slate-500">Cargando registros…</p>
        ) : errorLista ? (
          <div className="px-3 py-4">
            <p className="text-[12px] text-rose-700">{errorLista}</p>
            <button
              type="button"
              onClick={() => {
                setErrorLista(null);
                setCargando(true);
                setRecarga((n) => n + 1);
              }}
              className="mt-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700"
            >
              Reintentar
            </button>
          </div>
        ) : items.length === 0 ? (
          <p className="px-3 py-4 text-[12px] text-slate-500">
            Todavía no hay solicitudes para esta dignidad.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((it) => (
              <li key={it.folio} className="px-3 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] text-slate-400">{it.folio}</p>
                    <button
                      type="button"
                      onClick={() => onSeleccionar(it.territorio_id)}
                      className="mt-0.5 block max-w-full truncate text-left text-[13px] font-semibold text-slate-800 hover:underline"
                    >
                      {it.territorio}
                    </button>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {it.nivel === "CANTON" && it.provincia ? `${it.provincia} · ` : ""}
                      {it.candidato ?? "Sin candidato específico"}
                      {it.organizacion ? ` · ${it.organizacion}` : ""}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      ESTADOS[it.estado]?.clase ?? "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {ESTADOS[it.estado]?.texto ?? it.estado}
                  </span>
                </div>

                <p className="mt-1.5 text-[10px] text-slate-400">
                  {tipoTexto(it.tipo)} · {fecha(it.creado_en)}
                </p>

                {it.respuesta ? (
                  <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-600">
                    <span className="font-semibold text-slate-700">Respuesta: </span>
                    {it.respuesta}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
