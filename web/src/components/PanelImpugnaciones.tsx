"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import type {
  Candidato,
  DetalleTerritorio,
  EstadoImpugnacion,
  Impugnacion,
  RespuestaImpugnaciones,
  ResumenImpugnaciones,
  TerritorioTop,
  TipoImpugnacion,
} from "@/lib/tipos";

type Props = {
  dignidad: number;
  territorios: TerritorioTop[];
  onSeleccionar: (id: string) => void;
};

const TIPOS: { valor: TipoImpugnacion; texto: string }[] = [
  { valor: "impugnacion", texto: "Impugnación" },
  { valor: "revision_actas", texto: "Revisión de actas" },
  { valor: "recuento", texto: "Solicitud de recuento" },
  { valor: "nulidad", texto: "Nulidad de votos" },
  { valor: "otra", texto: "Otra observación" },
];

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

const CAMPO =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200";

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
  const [territorioId, setTerritorioId] = useState("");
  const [candidatos, setCandidatos] = useState<Candidato[]>([]);
  const [candidatoIdx, setCandidatoIdx] = useState("");
  const [tipo, setTipo] = useState<TipoImpugnacion>("impugnacion");
  const [motivo, setMotivo] = useState("");
  const [nombre, setNombre] = useState("");
  const [contacto, setContacto] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [sitioWeb, setSitioWeb] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [exito, setExito] = useState<{ folio: string } | null>(null);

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

  // Candidatos del territorio elegido, para poder precisar la observación.
  useEffect(() => {
    if (!territorioId) return;
    const ctrl = new AbortController();

    (async () => {
      try {
        const respuesta = await fetch(
          `/api/territorio/${encodeURIComponent(territorioId)}?dignidad=${dignidad}`,
          { signal: ctrl.signal },
        );
        if (!respuesta.ok) throw new Error("sin detalle");
        const datos: DetalleTerritorio = await respuesta.json();
        if (!ctrl.signal.aborted) setCandidatos(datos.candidatos ?? []);
      } catch {
        if (!ctrl.signal.aborted) setCandidatos([]);
      }
    })();

    return () => ctrl.abort();
  }, [territorioId, dignidad]);

  const opciones = useMemo(() => {
    const nivel = dignidad === 17 ? "PROVINCIA" : "CANTON";
    return [...territorios]
      .filter((t) => t.nivel === nivel)
      .sort((a, b) => a.territorio.localeCompare(b.territorio, "es"));
  }, [territorios, dignidad]);

  function cambiarTerritorio(id: string) {
    setTerritorioId(id);
    setCandidatoIdx("");
    setCandidatos([]);
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorForm(null);
    setExito(null);

    if (!territorioId) {
      setErrorForm("Selecciona la provincia o el cantón.");
      return;
    }
    if (motivo.trim().length < 20) {
      setErrorForm("El detalle debe tener al menos 20 caracteres.");
      return;
    }
    if (nombre.trim().length < 3) {
      setErrorForm("Escribe tu nombre (mínimo 3 caracteres).");
      return;
    }
    if (!acepta) {
      setErrorForm("Debes aceptar la declaración para registrar la solicitud.");
      return;
    }

    const elegido = candidatoIdx === "" ? null : candidatos[Number(candidatoIdx)] ?? null;
    setEnviando(true);
    try {
      const respuesta = await fetch("/api/impugnaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dignidad,
          territorio_id: territorioId,
          tipo,
          motivo,
          nombre,
          contacto,
          acepta,
          candidato: elegido?.candidato ?? "",
          organizacion: elegido?.organizacion ?? "",
          sitio_web: sitioWeb,
        }),
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) {
        setErrorForm(
          typeof datos.error === "string"
            ? datos.error
            : "No se pudo registrar la solicitud.",
        );
        return;
      }

      setExito({ folio: String(datos.folio ?? "") });
      setTerritorioId("");
      setCandidatoIdx("");
      setCandidatos([]);
      setTipo("impugnacion");
      setMotivo("");
      setNombre("");
      setContacto("");
      setAcepta(false);
      setSitioWeb("");
      setCargando(true);
      setRecarga((n) => n + 1);
    } catch {
      setErrorForm("No se pudo conectar con el servidor. Intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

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

      {exito ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[12px] leading-relaxed text-emerald-900">
          <p className="font-semibold">Solicitud registrada</p>
          <p className="mt-1">
            Guarda el folio{" "}
            <span className="font-mono font-semibold">{exito.folio}</span> para
            dar seguimiento. El detalle no se publica.
          </p>
          <button
            type="button"
            onClick={() => setExito(null)}
            className="mt-2 text-[11px] font-semibold text-emerald-800 underline"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {mostrarForm ? (
        <form
          onSubmit={enviar}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div>
            <label htmlFor="imp-territorio" className="text-[11px] font-medium text-slate-600">
              {dignidad === 17 ? "Provincia" : "Cantón"}
            </label>
            <select
              id="imp-territorio"
              value={territorioId}
              onChange={(e) => cambiarTerritorio(e.target.value)}
              className={CAMPO}
              required
            >
              <option value="">Selecciona…</option>
              {opciones.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nivel === "CANTON" && t.provincia
                    ? `${t.territorio} · ${t.provincia}`
                    : t.territorio}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="imp-candidato" className="text-[11px] font-medium text-slate-600">
              Candidato u organización (opcional)
            </label>
            <select
              id="imp-candidato"
              value={candidatoIdx}
              onChange={(e) => setCandidatoIdx(e.target.value)}
              className={CAMPO}
              disabled={!territorioId || candidatos.length === 0}
            >
              <option value="">
                {territorioId
                  ? candidatos.length
                    ? "No especificar"
                    : "Sin candidatos disponibles"
                  : "Elige primero el territorio"}
              </option>
              {candidatos.map((c, i) => (
                <option key={`${c.puesto}-${c.candidato ?? i}`} value={String(i)}>
                  {[c.candidato, c.organizacion].filter(Boolean).join(" · ") ||
                    `Opción ${c.puesto}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="imp-tipo" className="text-[11px] font-medium text-slate-600">
              Tipo de solicitud
            </label>
            <select
              id="imp-tipo"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoImpugnacion)}
              className={CAMPO}
            >
              {TIPOS.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.texto}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="imp-motivo" className="text-[11px] font-medium text-slate-600">
              Detalle de la observación
            </label>
            <textarea
              id="imp-motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className={`${CAMPO} min-h-24 resize-y`}
              maxLength={2000}
              minLength={20}
              rows={4}
              placeholder="Describe el hecho, el acta o el dato que se debe revisar."
              required
            />
            <p className="mt-1 text-[10px] text-slate-400">
              Mínimo 20 caracteres. No incluyas datos personales de terceros.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="imp-nombre" className="text-[11px] font-medium text-slate-600">
                Tu nombre
              </label>
              <input
                id="imp-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className={CAMPO}
                maxLength={120}
                minLength={3}
                autoComplete="name"
                required
              />
            </div>
            <div>
              <label htmlFor="imp-contacto" className="text-[11px] font-medium text-slate-600">
                Contacto (opcional)
              </label>
              <input
                id="imp-contacto"
                value={contacto}
                onChange={(e) => setContacto(e.target.value)}
                className={CAMPO}
                maxLength={160}
                autoComplete="email"
                placeholder="Correo o teléfono"
              />
            </div>
          </div>

          <div className="hidden" aria-hidden="true">
            <label htmlFor="imp-sitio">Sitio web</label>
            <input
              id="imp-sitio"
              tabIndex={-1}
              autoComplete="off"
              value={sitioWeb}
              onChange={(e) => setSitioWeb(e.target.value)}
            />
          </div>

          <label className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-600">
            <input
              type="checkbox"
              checked={acepta}
              onChange={(e) => setAcepta(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
            />
            <span>
              Declaro que la información es veraz y acepto que el equipo la
              revise. Mi nombre y mi contacto no se publican.
            </span>
          </label>

          {errorForm ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-800">
              {errorForm}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={enviando}
            className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {enviando ? "Registrando…" : "Registrar solicitud"}
          </button>

          <p className="text-[10px] leading-relaxed text-slate-400">
            Este registro es informativo y no sustituye una impugnación formal
            ante el CNE.
          </p>
        </form>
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
